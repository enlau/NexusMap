import type { Document, MapSummary } from '../model/types'

export type MapSnapshot = Readonly<{
  document: Document
  revision: string
  title?: string
}>
export type SaveInput = Readonly<{
  document: Document
  baseRevision: string
  mutationId: string
}>

/** Each save atomically replaces a tree at one expected backend revision. */
export interface MapRepository {
  readonly mode?: 'local' | 'remote'
  create?(title: string, signal: AbortSignal): Promise<MapSnapshot>
  list(signal: AbortSignal): Promise<readonly MapSummary[]>
  load(id: string, signal: AbortSignal): Promise<MapSnapshot>
  save(
    input: SaveInput,
    signal: AbortSignal,
  ): Promise<Readonly<{ revision: string }>>
}
