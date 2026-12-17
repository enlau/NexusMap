import type { Document, MapEdge, MapNode } from '../model/types'
import { GEOMETRY } from '../engine/geometryConfig'
/** Deterministic geometry for repeatable culling and later performance work. */
export function generateMap(count: number): Document {
  const nodes: Record<string, MapNode> = {},
    edges: Record<string, MapEdge> = {},
    order: string[] = []
  for (let index = 0; index < Math.max(1, count); index++) {
    const id = `topic-${index}`
    order.push(id)
    nodes[id] = Object.freeze({
      id,
      label: index === 0 ? 'Big picture' : `Topic ${index}`,
      kind: 'topic',
      position: Object.freeze({
        x: (index % 20) * 320,
        y: Math.floor(index / 20) * 130,
      }),
      size: GEOMETRY.defaultNodeSize,
    })
    if (index) {
      const edgeId = `edge-${index}`
      edges[edgeId] = Object.freeze({
        id: edgeId,
        sourceId: `topic-${Math.floor((index - 1) / 3)}`,
        targetId: id,
        kind: 'hierarchy',
      })
    }
  }
  return Object.freeze({
    mapId: 'large',
    nodesById: Object.freeze(nodes),
    edgesById: Object.freeze(edges),
    nodeOrder: Object.freeze(order),
  })
}
export function crossingMap(): Document {
  const makeNode = (id: string, x: number): MapNode =>
    Object.freeze({
      id,
      label: id,
      kind: 'topic',
      position: Object.freeze({ x, y: 0 }),
      size: GEOMETRY.defaultNodeSize,
    })
  return Object.freeze({
    mapId: 'crossing',
    nodesById: Object.freeze({
      left: makeNode('left', -2000),
      right: makeNode('right', 2000),
    }),
    edgesById: Object.freeze({
      bridge: Object.freeze({
        id: 'bridge',
        sourceId: 'left',
        targetId: 'right',
        kind: 'hierarchy',
      }),
    }),
    nodeOrder: Object.freeze(['left', 'right']),
  })
}
