import { describe, expect, it } from 'vitest'
import { decodeSnapshot, encodeNodes } from './mapCodec'

const map = '10000000-0000-4000-8000-000000000000'
const root = '20000000-0000-4000-8000-000000000000'
const child = '30000000-0000-4000-8000-000000000000'
const topic = (id: string, parent_id: string | null) => ({
  id,
  parent_id,
  mind_map_id: map,
  title: 'Topic',
  content: 'Keep this',
  x: 1.125,
  y: -2,
  style: { color: '#123456', shape: 'ellipse' },
  sort_order: 4,
})
const response = () => ({
  data: {
    id: map,
    title: 'Map',
    description: null,
    revision: 2,
    nodes: [topic(root, null), topic(child, root)],
  },
})
describe('Laravel snapshot boundary', () => {
  it('maps hierarchy and preserves all editable and non-rendered metadata', () => {
    const snapshot = decodeSnapshot(response(), map)
    expect(snapshot.revision).toBe('2')
    expect(snapshot.document.edgesById[`edge-${child}`]).toMatchObject({
      sourceId: root,
      targetId: child,
    })
    expect(encodeNodes(snapshot.document)[1]).toEqual({
      id: child,
      parent_id: root,
      title: 'Topic',
      content: 'Keep this',
      x: 1.125,
      y: -2,
      style: { color: '#123456', shape: 'ellipse', width: 220, height: 72 },
      sort_order: 4,
    })
    expect(Object.isFrozen(snapshot.document.nodesById[root]?.style)).toBe(true)
  })
  it('rejects foreign nodes, duplicate IDs, cycles, missing parents, and imprecise revisions', () => {
    const cases = [response(), response(), response(), response(), response()]
    cases[0]!.data.nodes[0]!.mind_map_id = child
    cases[1]!.data.nodes[1]!.id = root
    cases[2]!.data.nodes[0]!.parent_id = child
    cases[3]!.data.nodes[1]!.parent_id = map
    cases[4]!.data.revision = Number.MAX_SAFE_INTEGER + 1
    for (const value of cases)
      expect(() => decodeSnapshot(value)).toThrow('server map is invalid')
  })
})

describe('color persistence without changing the Laravel contract', () => {
  it('encodes the theme as style.color, restores it on reload, and removes it for system skin', async () => {
    const { colorThemeCommand, applyCommand } =
      await import('../model/commands')
    const original = decodeSnapshot(response()).document
    const tinted = applyCommand(
      original,
      colorThemeCommand(original, child, 'soft-mint'),
      'after',
    )
    const encoded = encodeNodes(tinted)
    expect(encoded[1]?.style).toEqual({
      color: '#DCEDE4',
      shape: 'ellipse',
      width: 220,
      height: 72,
    })
    expect(encoded[1]).not.toHaveProperty('colorTheme')
    const reloaded = decodeSnapshot({
      data: {
        ...response().data,
        nodes: encoded.map((node) => ({ ...node, mind_map_id: map })),
      },
    }).document
    expect(reloaded.nodesById[child]?.colorTheme).toBe('soft-mint')
    expect(colorThemeCommand(reloaded, child, 'soft-mint').nodes).toHaveLength(
      0,
    )
    const reset = applyCommand(
      reloaded,
      colorThemeCommand(reloaded, child, null),
      'after',
    )
    expect(encodeNodes(reset)[1]?.style).toEqual({
      shape: 'ellipse',
      width: 220,
      height: 72,
    })
    expect(reset.nodesById[child]?.content).toBe('Keep this')
    expect(reset.nodesById[child]?.position).toBe(
      reloaded.nodesById[child]?.position,
    )
  })
})

it('round-trips measured dimensions and rejects malformed geometry while supporting legacy styles', () => {
  const legacy = decodeSnapshot(response()).document
  expect(legacy.nodesById[root]?.size).toEqual({ width: 220, height: 72 })
  const sized = {
    ...legacy,
    nodesById: {
      ...legacy.nodesById,
      [root]: {
        ...legacy.nodesById[root]!,
        size: { width: 220, height: 418.125 },
      },
    },
  }
  const nodes = encodeNodes(sized).map((node) => ({
    ...node,
    mind_map_id: map,
  }))
  expect(
    decodeSnapshot({ data: { ...response().data, nodes } }).document.nodesById[
      root
    ]?.size,
  ).toEqual(sized.nodesById[root]?.size)
  for (const height of [0, -1, '200', null, Infinity, 1_000_001]) {
    const invalid = { ...nodes[0], style: { ...nodes[0]?.style, height } }
    expect(() =>
      decodeSnapshot({
        data: { ...response().data, nodes: [invalid, nodes[1]] },
      }),
    ).toThrow()
  }
})
