import { describe, expect, it } from 'vitest'
import { demoDocument } from '../fixtures/demoMap'
import { createDocumentStore } from './createDocumentStore'
import { createEditorStores } from './createEditorStores'
import {
  createChildCommand,
  deleteSubtreesCommand,
  moveCommand,
  renameCommand,
} from '../model/commands'
import { assertValidDocument } from '../model/invariants'

describe('document transactions', () => {
  it('moves multiple nodes once, preserves untouched references and clears redo on a new edit', () => {
    const store = createDocumentStore(demoDocument)
    store
      .getState()
      .execute(createChildCommand(store.getState().document, 'root', 'child'))
    store
      .getState()
      .execute(
        createChildCommand(store.getState().document, 'root', 'untouched'),
      )
    const before = store.getState().document
    store.getState().execute(
      moveCommand(before, {
        root: { x: 50, y: 20 },
        child: { x: 370, y: 20 },
      }),
    )
    expect(store.getState().past).toHaveLength(3)
    expect(store.getState().document.nodesById.untouched).toBe(
      before.nodesById.untouched,
    )
    store.getState().undo()
    expect(store.getState().document).toEqual(before)
    store.getState().redo()
    expect(store.getState().document.nodesById.root?.position).toEqual({
      x: 50,
      y: 20,
    })
    store.getState().undo()
    store
      .getState()
      .execute(renameCommand(store.getState().document, 'root', 'New root'))
    expect(store.getState().future).toHaveLength(0)
    expect(store.getState().sequence).toBe(7)
  })
  it('restores deleted descendants, incident edges and exact ordering; protects root', () => {
    const store = createDocumentStore(demoDocument)
    for (const [parent, id] of [
      ['root', 'a'],
      ['a', 'b'],
      ['root', 'c'],
    ] as const)
      store
        .getState()
        .execute(createChildCommand(store.getState().document, parent, id))
    const before = store.getState().document
    store.getState().execute(deleteSubtreesCommand(before, new Set(['a'])))
    expect(store.getState().document.nodeOrder).toEqual(['root', 'c'])
    expect(Object.keys(store.getState().document.edgesById)).toEqual(['edge-c'])
    store.getState().undo()
    expect(store.getState().document).toEqual(before)
    const sequence = store.getState().sequence
    expect(
      store
        .getState()
        .execute(
          deleteSubtreesCommand(store.getState().document, new Set(['root'])),
        ),
    ).toBe(false)
    expect(store.getState().sequence).toBe(sequence)
  })
  it('ignores no-ops and caps retained command history', () => {
    const store = createDocumentStore(demoDocument, {
      commands: 2,
      bytes: 1_000_000,
    })
    expect(
      store
        .getState()
        .execute(moveCommand(demoDocument, { root: { x: 0, y: 0 } })),
    ).toBe(false)
    for (const label of ['one', 'two', 'three'])
      store
        .getState()
        .execute(renameCommand(store.getState().document, 'root', label))
    expect(store.getState().past).toHaveLength(2)
    store.getState().undo()
    store.getState().undo()
    store.getState().undo()
    expect(store.getState().document.nodesById.root?.label).toBe('one')
  })
  it('isolates editor sessions and rejects malformed geometry or hierarchy', () => {
    const a = createEditorStores(demoDocument),
      b = createEditorStores(demoDocument)
    a.document
      .getState()
      .execute(renameCommand(demoDocument, 'root', 'Session A'))
    a.ui.setState({ selectedIds: new Set(['root']) })
    expect(b.document.getState().document.nodesById.root?.label).toBe(
      'Your first idea',
    )
    expect(b.ui.getState().selectedIds.size).toBe(0)
    expect(b.sync.getState().status).toBe('local-only')
    expect(() =>
      assertValidDocument({
        ...demoDocument,
        edgesById: {
          bad: {
            id: 'bad',
            kind: 'hierarchy',
            sourceId: 'root',
            targetId: 'missing',
          },
        },
      }),
    ).toThrow()
    const root = demoDocument.nodesById.root!
    expect(() =>
      assertValidDocument({
        ...demoDocument,
        nodesById: { root: { ...root, position: { x: NaN, y: 0 } } },
      }),
    ).toThrow()
    const store = createDocumentStore(demoDocument)
    store.getState().execute(createChildCommand(demoDocument, 'root', 'child'))
    const map = store.getState().document
    expect(() =>
      assertValidDocument({
        ...map,
        edgesById: {
          ...map.edgesById,
          cycle: {
            id: 'cycle',
            kind: 'hierarchy',
            sourceId: 'child',
            targetId: 'root',
          },
        },
      }),
    ).toThrow()
  })
})

describe('measured node dimensions', () => {
  it('tracks immutable dimension changes without adding undo steps and restores matching geometry through history', () => {
    const store = createDocumentStore(demoDocument)
    const original = store.getState().document.nodesById.root!
    store
      .getState()
      .execute(
        renameCommand(
          store.getState().document,
          'root',
          original.label,
          'A long paragraph',
        ),
      )
    store.getState().updateNodeSize('root', { width: 220, height: 220.125 })
    expect(store.getState().sequence).toBe(2)
    expect(store.getState().past).toHaveLength(1)
    expect(original.size.height).toBe(72)
    expect(store.getState().document.nodesById.root?.position).toBe(
      original.position,
    )
    store.getState().undo()
    expect(store.getState().document.nodesById.root?.size.height).toBe(72)
    expect(store.getState().document.nodesById.root?.content).toBe(
      original.content,
    )
    // A font/measurement update must not discard redo, even when the node is culled later.
    store.getState().updateNodeSize('root', { width: 220, height: 80 })
    expect(store.getState().future).toHaveLength(1)
    store.getState().redo()
    expect(store.getState().document.nodesById.root?.size.height).toBe(220.125)
    store.getState().undo()
    expect(store.getState().document.nodesById.root?.size.height).toBe(80)
  })
  it('ignores duplicate measurements, missing nodes and invalid sizes without dirtying the document', () => {
    const store = createDocumentStore(demoDocument)
    for (const height of [0, -1, NaN, Infinity, 1_000_001])
      expect(
        store.getState().updateNodeSize('root', { width: 220, height }),
      ).toBe(false)
    expect(
      store.getState().updateNodeSize('missing', { width: 220, height: 72 }),
    ).toBe(false)
    expect(
      store.getState().updateNodeSize('root', { width: 220, height: 72 }),
    ).toBe(false)
    expect(
      store
        .getState()
        .execute(renameCommand(demoDocument, 'root', 'Your first idea', '')),
    ).toBe(false)
    expect(store.getState().sequence).toBe(0)
  })
})
