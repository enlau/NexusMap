import { ApiError } from '@/shared/api/ApiError'
import type { MapRepository } from '../persistence/MapRepository'
import { demoDocument, demoSummary } from './demoMap'
import { generateMap, crossingMap } from './generateMap'

/** Read-only fixture adapter: no server requests and no simulated durable save. */
export function createFixtureRepository(): MapRepository {
  return {
    mode: 'local',
    async list(signal) {
      signal.throwIfAborted()
      return Object.freeze([demoSummary])
    },
    async load(id, signal) {
      signal.throwIfAborted()
      if (id === 'large')
        return Object.freeze({
          document: generateMap(500),
          revision: 'fixture-1',
        })
      if (id === 'crossing')
        return Object.freeze({ document: crossingMap(), revision: 'fixture-1' })
      if (id !== demoDocument.mapId)
        throw new ApiError(
          'not-found',
          'This map is not available in the preview.',
          404,
        )
      return Object.freeze({ document: demoDocument, revision: 'fixture-1' })
    },
    async save(_input, signal) {
      signal.throwIfAborted()
      throw new ApiError(
        'unsupported',
        'Edits are local to this session. Use a server map for durable saving.',
      )
    },
  }
}
