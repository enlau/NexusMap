import { getNodeColorTheme, themeFromColor } from '../model/nodeColorThemes'
import { z } from 'zod'
import { ApiError } from '@/shared/api/ApiError'
import { assertValidDocument } from '../model/invariants'
import type { Document, MapEdge, MapNode } from '../model/types'
import type { MapSnapshot } from './MapRepository'

const coordinate = z.number().finite().min(-1_000_000).max(1_000_000)
export const revisionSchema = z
  .number()
  .int()
  .min(1)
  .max(Number.MAX_SAFE_INTEGER)
const styleSchema = z
  .object({
    color: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .optional(),
    shape: z.enum(['rectangle', 'rounded', 'ellipse']).optional(),
    width: z.number().finite().positive().max(1_000_000).optional(),
    height: z.number().finite().positive().max(1_000_000).optional(),
  })
  .strict()
export const nodeSchema = z.object({
  id: z.uuid(),
  mind_map_id: z.uuid(),
  parent_id: z.uuid().nullable(),
  title: z.string().min(1).max(255),
  content: z.string().max(20_000).nullable(),
  x: coordinate,
  y: coordinate,
  sort_order: z.number().int().min(0),
  style: styleSchema,
})
export const summarySchema = z.object({
  id: z.uuid(),
  title: z.string(),
  description: z.string().nullable(),
  revision: revisionSchema,
})
const snapshotSchema = summarySchema.extend({
  nodes: z.array(nodeSchema).min(1).max(5000),
})
export function decodeSnapshot(raw: unknown, expectedId?: string): MapSnapshot {
  try {
    const { data } = z.object({ data: snapshotSchema }).parse(raw)
    if (expectedId && data.id !== expectedId)
      throw new Error('Map identity mismatch.')
    const nodesById: Record<string, MapNode> = Object.create(null) as Record<
      string,
      MapNode
    >
    const edgesById: Record<string, MapEdge> = Object.create(null) as Record<
      string,
      MapEdge
    >
    for (const node of data.nodes) {
      if (node.mind_map_id !== data.id || nodesById[node.id])
        throw new Error('Invalid node identity.')
      const colorTheme = themeFromColor(node.style.color)
      nodesById[node.id] = Object.freeze({
        ...(colorTheme ? { colorTheme } : {}),
        id: node.id,
        label: node.title,
        kind: 'topic',
        position: Object.freeze({ x: node.x, y: node.y }),
        size: Object.freeze({
          width: node.style.width ?? 220,
          height: node.style.height ?? 72,
        }),
        content: node.content,
        style: Object.freeze({
          ...(node.style.color ? { color: node.style.color } : {}),
          ...(node.style.shape ? { shape: node.style.shape } : {}),
        }),
        sortOrder: node.sort_order,
      })
      if (node.parent_id) {
        const id = `edge-${node.id}`
        edgesById[id] = Object.freeze({
          id,
          sourceId: node.parent_id,
          targetId: node.id,
          kind: 'hierarchy',
        })
      }
    }
    const document: Document = Object.freeze({
      mapId: data.id,
      nodesById: Object.freeze(nodesById),
      edgesById: Object.freeze(edgesById),
      nodeOrder: Object.freeze(data.nodes.map((node) => node.id)),
    })
    assertValidDocument(document)
    return Object.freeze({
      document,
      revision: String(data.revision),
      title: data.title,
    })
  } catch {
    throw new ApiError(
      'invalid-response',
      'The server map is invalid. No local document was replaced.',
    )
  }
}

/** Preserve metadata the canvas does not edit; never silently discard unsupported edges. */
export function encodeNodes(document: Document) {
  assertValidDocument(document)
  const parents = new Map<string, string>()
  for (const edge of Object.values(document.edgesById)) {
    if (edge.kind !== 'hierarchy')
      throw new ApiError(
        'validation',
        'The API supports tree connections only.',
      )
    parents.set(edge.targetId, edge.sourceId)
  }
  return document.nodeOrder.map((id, index) => {
    const node = document.nodesById[id]!
    const result = nodeSchema.safeParse({
      id,
      mind_map_id: document.mapId,
      parent_id: parents.get(id) ?? null,
      title: node.label,
      content: node.content ?? null,
      style: {
        ...node.style,
        width: node.size.width,
        height: node.size.height,
        ...(node.colorTheme
          ? { color: getNodeColorTheme(node.colorTheme)!.background }
          : {}),
      },
      x: Math.round(node.position.x * 1000) / 1000,
      y: Math.round(node.position.y * 1000) / 1000,
      sort_order: node.sortOrder ?? index,
    })
    if (!result.success)
      throw new ApiError(
        'validation',
        'A topic exceeds the API limits (title 255 characters; body 20,000 characters; finite, positive dimensions; coordinates ±1,000,000). Your changes remain local.',
      )
    const { mind_map_id: _mapId, ...payload } = result.data
    void _mapId
    return payload
  })
}

/** Stable canonical form for reconciling an ambiguous transport failure. */
export function documentFingerprint(document: Document): string {
  return JSON.stringify(
    encodeNodes(document).sort((a, b) => a.id.localeCompare(b.id)),
  )
}
