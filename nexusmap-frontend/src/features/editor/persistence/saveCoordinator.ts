import { ApiError } from '@/shared/api/ApiError'
import type { EditorStores } from '../state/createEditorStores'
import type { Document } from '../model/types'
import type { MapRepository } from './MapRepository'
import { documentFingerprint } from './mapCodec'

type Attempt = Readonly<{
  document: Document
  sequence: number
  revision: string
  mutationId: string
}>
/** One writer per mounted session. Acknowledgements never hydrate or clear newer edits. */
export class SaveCoordinator {
  private unsubscribe: (() => void) | undefined
  private timer: ReturnType<typeof setTimeout> | undefined
  private firstDirtyAt: number | undefined
  private active = false
  private inFlight = false
  private uncertain: Attempt | undefined
  private lastRevision: string

  private readonly stores: EditorStores
  private readonly repository: MapRepository

  constructor(
    stores: EditorStores,
    repository: MapRepository,
    revision: string,
  ) {
    this.stores = stores
    this.repository = repository
    this.lastRevision = revision
  }

  start(): () => void {
    this.active = true
    if (this.stores.sync.getState().status === 'local-only') {
      this.stores.sync.setState({
        status: 'saved',
        serverRevision: this.lastRevision,
      })
    }
    this.unsubscribe = this.stores.document.subscribe(() => this.schedule())
    this.schedule()
    return () => {
      this.active = false
      this.unsubscribe?.()
      clearTimeout(this.timer)
      // Do not abort an accepted write and then assume it never reached the server.
    }
  }

  private dirty(): boolean {
    return (
      this.stores.document.getState().sequence >
      this.stores.sync.getState().savedSequence
    )
  }

  private schedule(): void {
    if (!this.active || !this.dirty()) return
    const status = this.stores.sync.getState().status
    if (status === 'error' || status === 'conflict') return
    this.firstDirtyAt ??= Date.now()
    if (this.inFlight) return
    this.stores.sync.setState({ status: 'pending' })
    clearTimeout(this.timer)
    this.timer = setTimeout(
      () => {
        void this.save()
      },
      Math.min(600, Math.max(0, 5000 - (Date.now() - this.firstDirtyAt))),
    )
  }

  private acknowledge(attempt: Attempt, revision: string): void {
    this.lastRevision = revision
    this.uncertain = undefined
    this.stores.sync.setState({
      status: 'saved',
      serverRevision: revision,
      savedSequence: attempt.sequence,
      error: null,
      errorKind: null,
      retryAt: null,
    })
  }

  private fail(error: unknown): void {
    const failure =
      error instanceof ApiError
        ? error
        : new ApiError(
            'server',
            'Saving could not finish. Your changes remain in this tab.',
          )
    this.stores.sync.setState({
      status: failure.kind === 'conflict' ? 'conflict' : 'error',
      error: failure.message,
      errorKind: failure.kind,
      retryAt:
        failure.retryAfterMs === null
          ? null
          : Date.now() + failure.retryAfterMs,
    })
  }

  private async reconcile(): Promise<void> {
    const attempt = this.uncertain
    if (!attempt) return
    const remote = await this.repository.load(
      attempt.document.mapId,
      AbortSignal.timeout(15_000),
    )
    if (
      documentFingerprint(remote.document) ===
      documentFingerprint(attempt.document)
    ) {
      this.acknowledge(attempt, remote.revision)
    } else if (remote.revision === attempt.revision) {
      // Retry still uses compare-and-swap. A late original write can only cause 409.
      this.uncertain = undefined
    } else {
      throw new ApiError(
        'conflict',
        'The server changed while a save could not be confirmed. Your local draft is intact.',
      )
    }
  }

  readonly loadServerCopy = async (
    preserve: (document: Document) => void,
  ): Promise<void> => {
    if (this.inFlight || this.stores.sync.getState().status !== 'conflict')
      return
    this.inFlight = true
    try {
      const remote = await this.repository.load(
        this.stores.document.getState().document.mapId,
        AbortSignal.timeout(15_000),
      )
      if (!this.active) return
      preserve(this.stores.document.getState().document)
      this.lastRevision = remote.revision
      this.uncertain = undefined
      this.firstDirtyAt = undefined
      this.stores.sync.setState({
        status: 'saved',
        serverRevision: remote.revision,
        savedSequence: 0,
        error: null,
        errorKind: null,
        retryAt: null,
      })
      this.stores.document.setState({
        document: remote.document,
        sequence: 0,
        past: [],
        future: [],
      })
    } catch (error) {
      this.stores.sync.setState({
        status: 'conflict',
        error:
          error instanceof Error
            ? error.message
            : 'The server copy could not be loaded.',
      })
    } finally {
      this.inFlight = false
    }
  }

  readonly retry = async (): Promise<void> => {
    if (
      !this.active ||
      this.inFlight ||
      this.stores.sync.getState().status === 'conflict'
    )
      return
    if ((this.stores.sync.getState().retryAt ?? 0) > Date.now()) return
    this.inFlight = true
    this.stores.sync.setState({ status: 'saving' })
    try {
      await this.reconcile()
      this.stores.sync.setState({
        status: 'saved',
        error: null,
        errorKind: null,
        retryAt: null,
      })
    } catch (error) {
      this.fail(error)
    } finally {
      this.inFlight = false
      this.schedule()
    }
  }

  private async save(): Promise<void> {
    if (!this.active || this.inFlight || !this.dirty()) return
    this.inFlight = true
    this.firstDirtyAt = undefined
    const state = this.stores.document.getState()
    const attempt: Attempt = {
      document: state.document,
      sequence: state.sequence,
      revision: this.lastRevision,
      mutationId: crypto.randomUUID(),
    }
    this.stores.sync.setState({ status: 'saving' })
    try {
      const result = await this.repository.save(
        {
          document: attempt.document,
          baseRevision: attempt.revision,
          mutationId: attempt.mutationId,
        },
        AbortSignal.timeout(15_000),
      )
      this.acknowledge(attempt, result.revision)
    } catch (error) {
      // Transport, timeout, 5xx or invalid response can hide a committed write.
      if (
        !(error instanceof ApiError) ||
        ['network', 'server', 'invalid-response'].includes(error.kind)
      )
        this.uncertain = attempt
      this.fail(error)
    } finally {
      this.inFlight = false
      this.schedule()
    }
  }
}
