import { useEffect, useRef, useSyncExternalStore } from 'react'
import { useBlocker } from 'react-router'
import { SignInForm } from '@/shared/ui/SignInForm'
import {
  useEditorSelector,
  useEditorSession,
  useSyncSelector,
} from '../../hooks/useEditorSelector'
import { exportDraft } from '../../persistence/exportDraft'

const subscribeConnectivity = (notify: () => void) => {
  window.addEventListener('online', notify)
  window.addEventListener('offline', notify)
  return () => {
    window.removeEventListener('online', notify)
    window.removeEventListener('offline', notify)
  }
}
export function PersistenceNotice() {
  const { stores, controller, coordinator } = useEditorSession()
  const sync = useSyncSelector((state) => state)
  const sequence = useEditorSelector((state) => state.sequence)
  const online = useSyncExternalStore(
    subscribeConnectivity,
    () => navigator.onLine,
    () => true,
  )
  const dirty = Boolean(coordinator) && sequence > sync.savedSequence
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && currentLocation.pathname !== nextLocation.pathname,
  )
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!dirty) return
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [dirty])
  useEffect(() => {
    if (blocker.state === 'blocked') dialog.current?.showModal()
    else dialog.current?.close()
  }, [blocker.state])
  if (!coordinator) return null
  const download = () => exportDraft(stores.document.getState().document)
  return (
    <>
      {(!online || sync.error) && (
        <section
          role="alert"
          className="max-h-[45dvh] shrink-0 overflow-y-auto border-b border-line bg-surface px-5 py-3 text-body-sm"
        >
          <p>
            {!online
              ? 'You are offline. Changes remain in this tab until saved.'
              : sync.error}
          </p>
          {sync.status === 'conflict' && (
            <p className="mt-1 text-muted">
              A newer server version exists. Keep editing here or download your
              draft before loading the server copy.
            </p>
          )}
          <div className="mt-2 flex flex-wrap gap-4">
            <button type="button" className="underline" onClick={download}>
              Download local draft
            </button>
            {sync.status === 'error' && (
              <button
                type="button"
                disabled={!online}
                className="underline disabled:opacity-40"
                onClick={() => {
                  void coordinator.retry()
                }}
              >
                Retry save
              </button>
            )}
            {sync.status === 'conflict' && (
              <button
                type="button"
                disabled={!online}
                className="underline disabled:opacity-40"
                onClick={() => {
                  controller.cancelGesture()
                  void coordinator.loadServerCopy(exportDraft)
                }}
              >
                Download draft & load server copy
              </button>
            )}
          </div>
          {sync.retryAt !== null && (
            <p className="mt-1 text-muted">
              Try again after {new Date(sync.retryAt).toLocaleTimeString()}.
            </p>
          )}
          {sync.errorKind === 'unauthenticated' && (
            <div className="mt-3">
              <SignInForm
                onSuccess={() => {
                  void coordinator.retry()
                }}
              />
            </div>
          )}
        </section>
      )}
      <dialog
        ref={dialog}
        aria-labelledby="leave-title"
        onCancel={(event) => {
          event.preventDefault()
          if (blocker.state === 'blocked') blocker.reset()
        }}
        className="m-auto max-w-md rounded-panel border border-line bg-surface p-6 text-content shadow-panel backdrop:bg-content/20"
      >
        <h2 id="leave-title" className="text-heading">
          Unsaved changes
        </h2>
        <p className="mt-3 text-body-sm">
          Your latest changes have not reached the server. Stay here to save, or
          download a local draft before leaving.
        </p>
        <div className="mt-5 flex flex-wrap gap-4 text-body-sm">
          <button
            type="button"
            autoFocus
            className="rounded-control bg-action px-4 py-2 text-on-action"
            onClick={() => {
              if (blocker.state === 'blocked') blocker.reset()
            }}
          >
            Stay on canvas
          </button>
          <button
            type="button"
            className="underline"
            onClick={() => {
              download()
              if (blocker.state === 'blocked') blocker.proceed()
            }}
          >
            Download draft & leave
          </button>
          <button
            type="button"
            className="underline"
            onClick={() => {
              if (blocker.state === 'blocked') blocker.proceed()
            }}
          >
            Leave without saving
          </button>
        </div>
      </dialog>
    </>
  )
}
