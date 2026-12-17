import { z } from 'zod'
import { HttpClient } from '@/shared/api/HttpClient'
import { ApiError } from '@/shared/api/ApiError'
import type { MapSummary } from '../model/types'
import type { MapRepository } from './MapRepository'
import {
  decodeSnapshot,
  encodeNodes,
  revisionSchema,
  summarySchema,
} from './mapCodec'

const pageSchema = z.object({
  data: z.array(summarySchema),
  meta: z.object({
    current_page: z.number().int().positive(),
    last_page: z.number().int().positive(),
  }),
})
export function createHttpMapRepository(http: HttpClient): MapRepository {
  return {
    mode: 'remote',
    async list(signal) {
      const maps = new Map<string, MapSummary>()
      let page = 1
      while (true) {
        const result = pageSchema.safeParse(
          await http.request(`/api/v1/mind-maps?per_page=100&page=${page}`, {
            signal,
          }),
        )
        if (!result.success || result.data.meta.current_page !== page)
          throw new ApiError(
            'invalid-response',
            'The map list response is invalid.',
          )
        for (const map of result.data.data)
          maps.set(
            map.id,
            Object.freeze({
              id: map.id,
              title: map.title,
              description: map.description ?? '',
            }),
          )
        if (page >= result.data.meta.last_page) break
        page++
      }
      return Object.freeze([...maps.values()])
    },
    async load(id, signal) {
      if (!z.uuid().safeParse(id).success)
        throw new ApiError('not-found', 'This map address is invalid.')
      return decodeSnapshot(
        await http.request(`/api/v1/mind-maps/${id}`, { signal }),
        id,
      )
    },
    async create(title, signal) {
      return decodeSnapshot(
        await http.request('/api/v1/mind-maps', {
          method: 'POST',
          body: { title },
          signal,
        }),
      )
    },
    async save(input, signal) {
      const revision = revisionSchema.parse(Number(input.baseRevision))
      const result = z
        .object({ data: z.object({ id: z.uuid(), revision: revisionSchema }) })
        .safeParse(
          await http.request(
            `/api/v1/mind-maps/${input.document.mapId}/snapshot`,
            {
              method: 'PATCH',
              signal,
              body: {
                expected_revision: revision,
                nodes: encodeNodes(input.document),
              },
            },
          ),
        )
      if (
        !result.success ||
        result.data.data.id !== input.document.mapId ||
        result.data.data.revision !== revision + 1
      ) {
        throw new ApiError(
          'invalid-response',
          'The save acknowledgement could not be verified.',
        )
      }
      return Object.freeze({ revision: String(result.data.data.revision) })
    },
  }
}
