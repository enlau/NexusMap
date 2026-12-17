import { GEOMETRY } from '../engine/geometryConfig'
import type { Document, MapSummary } from '../model/types'

export const demoSummary: MapSummary = Object.freeze({
  id: 'demo',
  title: 'A space for ideas',
  description: 'Every big idea starts with one small thought.',
})

export const demoDocument: Document = Object.freeze({
  mapId: 'demo',
  nodesById: Object.freeze({
    root: Object.freeze({
      id: 'root',
      label: 'Your first idea',
      position: Object.freeze({ x: 0, y: 0 }),
      size: GEOMETRY.defaultNodeSize,
      kind: 'topic',
    }),
  }),
  edgesById: Object.freeze({}),
  nodeOrder: Object.freeze(['root']),
})
