import type { Document, Id } from './types'
export function rootId(map: Document): Id {
  const children = new Set(
    Object.values(map.edgesById)
      .filter((edge) => edge.kind === 'hierarchy')
      .map((edge) => edge.targetId),
  )
  const root = map.nodeOrder.find((id) => !children.has(id))
  if (!root) throw new Error('A map must have a root.')
  return root
}
export function assertValidDocument(map: Document): void {
  const nodes = Object.values(map.nodesById)
  if (
    !nodes.length ||
    !map.mapId ||
    new Set(map.nodeOrder).size !== nodes.length ||
    map.nodeOrder.length !== nodes.length ||
    map.nodeOrder.some((id) => !map.nodesById[id])
  )
    throw new Error('Node order must contain every node exactly once.')
  for (const [id, node] of Object.entries(map.nodesById)) {
    if (
      !id ||
      node.id !== id ||
      ![
        node.position.x,
        node.position.y,
        node.size.width,
        node.size.height,
      ].every(Number.isFinite) ||
      node.size.width <= 0 ||
      node.size.height <= 0
    )
      throw new Error('Invalid node geometry or identity.')
  }
  const parent = new Map<Id, Id>()
  for (const [id, edge] of Object.entries(map.edgesById)) {
    if (
      id !== edge.id ||
      !map.nodesById[edge.sourceId] ||
      !map.nodesById[edge.targetId]
    )
      throw new Error('Edge endpoints must exist.')
    if (edge.kind === 'hierarchy') {
      if (parent.has(edge.targetId))
        throw new Error('A topic cannot have two parents.')
      parent.set(edge.targetId, edge.sourceId)
    }
  }
  if (nodes.filter((node) => !parent.has(node.id)).length !== 1)
    throw new Error('A tree must have exactly one root.')
  const complete = new Set<Id>()
  for (const node of nodes) {
    const path = new Set<Id>()
    let current: Id | undefined = node.id
    while (current !== undefined && !complete.has(current)) {
      if (path.has(current)) throw new Error('Hierarchy cycles are forbidden.')
      path.add(current)
      current = parent.get(current)
    }
    for (const id of path) complete.add(id)
  }
}
