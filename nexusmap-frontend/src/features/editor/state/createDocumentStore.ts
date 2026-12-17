import { createStore } from 'zustand/vanilla'
import type { Document, MapNode, Size } from '../model/types'
import { applyCommand, type EditCommand } from '../model/commands'
import { assertValidDocument } from '../model/invariants'

type HistoryEntry = Readonly<{ command: EditCommand; bytes: number }>
export type DocumentState = Readonly<{
  document: Document
  sequence: number
  past: readonly HistoryEntry[]
  future: readonly HistoryEntry[]
  execute: (command: EditCommand) => boolean
  updateNodeSize: (id: string, size: Size) => boolean
  undo: () => void
  redo: () => void
}>
export function createDocumentStore(
  document: Document,
  limits = { commands: 200, bytes: 10_000_000 },
) {
  assertValidDocument(document)
  return createStore<DocumentState>()((set, get) => ({
    document,
    sequence: 0,
    past: [],
    future: [],
    execute(command) {
      if (!command.nodes.length && !command.edges.length) return false
      const state = get(),
        next = applyCommand(state.document, command, 'after')
      assertValidDocument(next)
      const entry = { command, bytes: JSON.stringify(command).length * 2 }
      const past = [...state.past, entry]
      let bytes = past.reduce((total, item) => total + item.bytes, 0)
      while (
        past.length > 1 &&
        (past.length > limits.commands || bytes > limits.bytes)
      )
        bytes -= past.shift()?.bytes ?? 0
      set({ document: next, sequence: state.sequence + 1, past, future: [] })
      return true
    },
    updateNodeSize(id, size) {
      const state = get(),
        current = state.document.nodesById[id]
      if (
        !current ||
        ![size.width, size.height].every(
          (value) => Number.isFinite(value) && value > 0 && value <= 1_000_000,
        )
      )
        return false
      // CSS layout is quantized; discard subpixel noise and do not multiply by camera zoom.
      const measured = Object.freeze({
        width: Math.ceil(size.width * 64) / 64,
        height: Math.ceil(size.height * 64) / 64,
      })
      if (
        current.size.width === measured.width &&
        current.size.height === measured.height
      )
        return false
      const after = Object.freeze({ ...current, size: measured })
      // Dimensions are derived from text, not an extra user undo step. Update matching
      // historical text versions so undo/redo cannot restore stale offscreen bounds.
      const resizeVersion = (node: MapNode | null): MapNode | null =>
        node &&
        node.id === id &&
        node.label === current.label &&
        (node.content ?? '') === (current.content ?? '') &&
        node.size.width === current.size.width
          ? Object.freeze({ ...node, size: measured })
          : node
      const resizeEntry = (entry: HistoryEntry): HistoryEntry => {
        if (!entry.command.nodes.some((change) => change.id === id))
          return entry
        const command = {
          ...entry.command,
          nodes: entry.command.nodes.map((change) =>
            change.id === id
              ? {
                  ...change,
                  before: resizeVersion(change.before),
                  after: resizeVersion(change.after),
                }
              : change,
          ),
        }
        return { command, bytes: JSON.stringify(command).length * 2 }
      }
      set({
        document: Object.freeze({
          ...state.document,
          nodesById: Object.freeze({
            ...state.document.nodesById,
            [id]: after,
          }),
        }),
        sequence: state.sequence + 1,
        past: state.past.map(resizeEntry),
        future: state.future.map(resizeEntry),
      })
      return true
    },
    undo() {
      const state = get(),
        entry = state.past.at(-1)
      if (!entry) return
      set({
        document: applyCommand(state.document, entry.command, 'before'),
        sequence: state.sequence + 1,
        past: state.past.slice(0, -1),
        future: [...state.future, entry],
      })
    },
    redo() {
      const state = get(),
        entry = state.future.at(-1)
      if (!entry) return
      set({
        document: applyCommand(state.document, entry.command, 'after'),
        sequence: state.sequence + 1,
        past: [...state.past, entry],
        future: state.future.slice(0, -1),
      })
    },
  }))
}
export type DocumentStore = ReturnType<typeof createDocumentStore>
