import {
  getNodeColorTheme,
  randomNodeColorTheme,
  type NodeColorTheme,
} from './nodeColorThemes'
import type { Document, Id, MapEdge, MapNode, Point } from './types'
import { rootId } from './invariants'
import { GEOMETRY } from '../engine/geometryConfig'
export type EntityChange<T> = Readonly<{
  id: Id
  before: T | null
  after: T | null
}>
export type EditCommand = Readonly<{
  label: string
  nodes: readonly EntityChange<MapNode>[]
  edges: readonly EntityChange<MapEdge>[]
  order?: Readonly<{ before: readonly Id[]; after: readonly Id[] }>
}>

export function moveCommand(
  map: Document,
  positions: Readonly<Record<Id, Point>>,
): EditCommand {
  const nodes: EntityChange<MapNode>[] = []
  for (const [id, position] of Object.entries(positions)) {
    const before = map.nodesById[id]
    if (
      before &&
      (before.position.x !== position.x || before.position.y !== position.y)
    )
      nodes.push({
        id,
        before,
        after: Object.freeze({
          ...before,
          position: Object.freeze({ ...position }),
        }),
      })
  }
  return { label: 'Move topics', nodes, edges: [] }
}
export function renameCommand(
  map: Document,
  id: Id,
  label: string,
  content?: string | null,
): EditCommand {
  const before = map.nodesById[id],
    text = label.trim().slice(0, 255),
    body =
      content === undefined
        ? before?.content
        : content?.trim().slice(0, 20_000) || null
  return {
    label: 'Rename topic',
    nodes:
      before &&
      text &&
      (text !== before.label || (body ?? '') !== (before.content ?? ''))
        ? [
            {
              id,
              before,
              after: Object.freeze({
                ...before,
                label: text,
                ...(body !== undefined ? { content: body } : {}),
              }),
            },
          ]
        : [],
    edges: [],
  }
}
/** Color changes are ordinary document commands, so they participate in history and autosave. */
export function colorThemeCommand(
  map: Document,
  id: Id,
  theme: NodeColorTheme | null,
): EditCommand {
  const before = map.nodesById[id]
  if (
    !before ||
    (before.colorTheme === (theme ?? undefined) &&
      (theme !== null || !before.style?.color))
  )
    return { label: 'Change topic color', nodes: [], edges: [] }
  const { colorTheme: _theme, style, ...node } = before
  const { color: _color, ...otherStyle } = style ?? {}
  void _theme
  void _color
  return {
    label: theme
      ? `Topic color: ${getNodeColorTheme(theme)?.label ?? theme}`
      : 'Topic color: System skin',
    nodes: [
      {
        id,
        before,
        after: Object.freeze({
          ...node,
          ...(theme ? { colorTheme: theme } : {}),
          ...(Object.keys(otherStyle).length
            ? { style: Object.freeze(otherStyle) }
            : {}),
        }),
      },
    ],
    edges: [],
  }
}

export function createChildCommand(
  map: Document,
  parentId: Id,
  id: Id,
  position?: Point,
): EditCommand {
  const parent = map.nodesById[parentId]
  if (!parent || map.nodesById[id] || map.edgesById[`edge-${id}`])
    throw new Error('Invalid parent or duplicate topic ID.')
  const count = Object.values(map.edgesById).filter(
    (e) => e.kind === 'hierarchy' && e.sourceId === parentId,
  ).length
  const node: MapNode = Object.freeze({
    id,
    label: 'New topic',
    kind: 'topic',
    colorTheme: randomNodeColorTheme(),
    size: GEOMETRY.defaultNodeSize,
    position: Object.freeze(
      position ?? {
        x: parent.position.x + parent.size.width + 100,
        y: parent.position.y + count * 120,
      },
    ),
  })
  const edge: MapEdge = Object.freeze({
    id: `edge-${id}`,
    sourceId: parentId,
    targetId: id,
    kind: 'hierarchy',
  })
  return {
    label: 'Create child',
    nodes: [{ id, before: null, after: node }],
    edges: [{ id: edge.id, before: null, after: edge }],
    order: { before: map.nodeOrder, after: [...map.nodeOrder, id] },
  }
}
export function deleteSubtreesCommand(
  map: Document,
  ids: ReadonlySet<Id>,
): EditCommand {
  const root = rootId(map)
  const remove = new Set(
    [...ids].filter((id) => id !== root && map.nodesById[id]),
  )
  const children = new Map<Id, Id[]>()
  for (const edge of Object.values(map.edgesById))
    if (edge.kind === 'hierarchy')
      children.set(edge.sourceId, [
        ...(children.get(edge.sourceId) ?? []),
        edge.targetId,
      ])
  for (const id of remove)
    for (const child of children.get(id) ?? []) remove.add(child)
  return {
    label: 'Delete subtree',
    nodes: [...remove].map((id) => ({
      id,
      before: map.nodesById[id] ?? null,
      after: null,
    })),
    edges: Object.values(map.edgesById)
      .filter((edge) => remove.has(edge.sourceId) || remove.has(edge.targetId))
      .map((edge) => ({ id: edge.id, before: edge, after: null })),
    order: {
      before: map.nodeOrder,
      after: map.nodeOrder.filter((id) => !remove.has(id)),
    },
  }
}
export function applyCommand(
  map: Document,
  command: EditCommand,
  direction: 'before' | 'after',
): Document {
  const nodes = { ...map.nodesById },
    edges = { ...map.edgesById }
  for (const change of command.nodes) {
    const value = change[direction]
    if (value) nodes[change.id] = value
    else delete nodes[change.id]
  }
  for (const change of command.edges) {
    const value = change[direction]
    if (value) edges[change.id] = value
    else delete edges[change.id]
  }
  return Object.freeze({
    ...map,
    nodesById: Object.freeze(nodes),
    edgesById: Object.freeze(edges),
    nodeOrder: Object.freeze([
      ...(command.order?.[direction] ?? map.nodeOrder),
    ]),
  })
}
