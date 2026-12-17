import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api/ApiError'
import { createEditorStores } from '../state/createEditorStores'
import { renameCommand } from '../model/commands'
import type { MapRepository, MapSnapshot } from './MapRepository'
import { decodeSnapshot } from './mapCodec'
import { SaveCoordinator } from './saveCoordinator'

const id = '20000000-0000-4000-8000-000000000000'
const initial = decodeSnapshot({
  data: {
    id: '10000000-0000-4000-8000-000000000000',
    title: 'Map',
    description: null,
    revision: 1,
    nodes: [
      {
        id,
        mind_map_id: '10000000-0000-4000-8000-000000000000',
        parent_id: null,
        title: 'Original',
        content: null,
        x: 0,
        y: 0,
        sort_order: 0,
        style: {},
      },
    ],
  },
})
function setup() {
  const save = vi
    .fn<MapRepository['save']>()
    .mockResolvedValue({ revision: '2' })
  const load = vi.fn<MapRepository['load']>().mockResolvedValue(initial)
  const stores = createEditorStores(initial.document)
  const coordinator = new SaveCoordinator(
    stores,
    { list: async () => [], load, save },
    '1',
  )
  const stop = coordinator.start()
  const edit = (title: string) => {
    const command = renameCommand(
      stores.document.getState().document,
      id,
      title,
    )
    if (command) stores.document.getState().execute(command)
  }
  return { stores, coordinator, save, load, edit, stop }
}
beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())
describe('serial revision-safe autosave', () => {
  it('debounces for 600ms, serializes writes and acknowledges only the captured sequence', async () => {
    const { save, edit, stores, stop } = setup()
    let finish: ((value: { revision: string }) => void) | undefined
    save.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    edit('One')
    await vi.advanceTimersByTimeAsync(599)
    expect(save).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    edit('Two')
    await vi.advanceTimersByTimeAsync(1000)
    expect(save).toHaveBeenCalledTimes(1)
    finish?.({ revision: '2' })
    await vi.advanceTimersByTimeAsync(0)
    expect(stores.sync.getState().savedSequence).toBe(1)
    expect(stores.document.getState().document.nodesById[id]?.label).toBe('Two')
    save.mockResolvedValue({ revision: '3' })
    await vi.advanceTimersByTimeAsync(600)
    expect(save.mock.calls[1]?.[0].baseRevision).toBe('2')
    expect(stores.sync.getState()).toMatchObject({
      savedSequence: 2,
      serverRevision: '3',
    })
    stop()
  })
  it('includes measured geometry in the debounced save using the current revision', async () => {
    const { stores, save, stop } = setup()
    stores.document.getState().updateNodeSize(id, { width: 220, height: 312.5 })
    await vi.advanceTimersByTimeAsync(599)
    expect(save).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(save.mock.calls[0]?.[0].document.nodesById[id]?.size).toEqual({
      width: 220,
      height: 312.5,
    })
    expect(save.mock.calls[0]?.[0].baseRevision).toBe('1')
    expect(stores.sync.getState().savedSequence).toBe(1)
    stop()
  })
  it('saves within five seconds of continuous edits and persists undo/redo', async () => {
    const { edit, save, stores, stop } = setup()
    for (let i = 0; i < 10; i++) {
      edit(String(i))
      await vi.advanceTimersByTimeAsync(500)
    }
    expect(save).toHaveBeenCalledTimes(1)
    stores.document.getState().undo()
    await vi.advanceTimersByTimeAsync(600)
    stores.document.getState().redo()
    await vi.advanceTimersByTimeAsync(600)
    expect(save).toHaveBeenCalledTimes(3)
    stop()
  })
  it('halts on 409, retains history and exports the current draft before explicit reload', async () => {
    const { edit, save, stores, coordinator, stop } = setup()
    save.mockRejectedValue(new ApiError('conflict', 'Stale', 409))
    edit('Local')
    await vi.advanceTimersByTimeAsync(600)
    edit('Newer local')
    await vi.advanceTimersByTimeAsync(6000)
    await coordinator.retry()
    expect(save).toHaveBeenCalledTimes(1)
    expect(stores.document.getState().past).toHaveLength(2)
    const preserve = vi.fn()
    await coordinator.loadServerCopy(preserve)
    expect(preserve.mock.calls[0]?.[0].nodesById[id].label).toBe('Newer local')
    expect(stores.document.getState().document.nodesById[id]?.label).toBe(
      'Original',
    )
    expect(stores.sync.getState().status).toBe('saved')
    stop()
  })
  it('reconciles a committed save whose response was lost without replaying it', async () => {
    const { edit, save, load, stores, coordinator, stop } = setup()
    save.mockRejectedValue(new ApiError('network', 'Lost acknowledgement'))
    edit('Committed')
    await vi.advanceTimersByTimeAsync(600)
    load.mockResolvedValue({
      document: stores.document.getState().document,
      revision: '2',
    })
    await coordinator.retry()
    await vi.advanceTimersByTimeAsync(1000)
    expect(save).toHaveBeenCalledTimes(1)
    expect(stores.sync.getState()).toMatchObject({
      status: 'saved',
      savedSequence: 1,
      serverRevision: '2',
    })
    stop()
  })
  it('does not overwrite another writer after an ambiguous failure', async () => {
    const { edit, save, load, coordinator, stores, stop } = setup()
    save.mockRejectedValue(new ApiError('server', 'Unknown outcome', 500))
    edit('Mine')
    await vi.advanceTimersByTimeAsync(600)
    load.mockResolvedValue({ ...initial, revision: '3' } satisfies MapSnapshot)
    await coordinator.retry()
    expect(stores.sync.getState().status).toBe('conflict')
    expect(save).toHaveBeenCalledTimes(1)
    stop()
  })
  it('cancels pending timers and survives a StrictMode setup/cleanup/setup', async () => {
    const { edit, save, coordinator, stop } = setup()
    edit('Pending')
    stop()
    await vi.advanceTimersByTimeAsync(1000)
    expect(save).not.toHaveBeenCalled()
    const cleanup = coordinator.start()
    await vi.advanceTimersByTimeAsync(600)
    expect(save).toHaveBeenCalledTimes(1)
    cleanup()
  })
  it('honors Retry-After before an explicit retry', async () => {
    const { edit, save, coordinator, stop } = setup()
    save.mockRejectedValueOnce(new ApiError('rate-limit', 'Wait', 429, 3000))
    edit('Limited')
    await vi.advanceTimersByTimeAsync(600)
    await coordinator.retry()
    await vi.advanceTimersByTimeAsync(1000)
    expect(save).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(2000)
    await coordinator.retry()
    await vi.advanceTimersByTimeAsync(600)
    expect(save).toHaveBeenCalledTimes(2)
    stop()
  })
})
