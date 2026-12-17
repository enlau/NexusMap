import { createStore } from 'zustand/vanilla'
import type { Id, Point } from '../model/types'
export type UIState = Readonly<{
  selectedIds: ReadonlySet<Id>
  focusedId: Id | null
  editingId: Id | null
  tool: 'select' | 'pan'
  contextMenu: Readonly<{
    client: Point
    world: Point
    nodeId: Id | null
  }> | null
  announcement: string
}>
export function createUIStore() {
  return createStore<UIState>()(() => ({
    selectedIds: new Set<Id>(),
    focusedId: null,
    editingId: null,
    tool: 'select',
    contextMenu: null,
    announcement: '',
  }))
}
export type UIStore = ReturnType<typeof createUIStore>
