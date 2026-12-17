import { createStore } from 'zustand/vanilla'
import type { ApiErrorKind } from '@/shared/api/ApiError'
export type SyncState = Readonly<{
  status: 'local-only' | 'pending' | 'saving' | 'saved' | 'error' | 'conflict'
  serverRevision: string | null
  savedSequence: number
  error: string | null
  errorKind: ApiErrorKind | null
  retryAt: number | null
}>
export function createSyncStore() {
  return createStore<SyncState>()(() => ({
    status: 'local-only',
    serverRevision: null,
    savedSequence: 0,
    error: null,
    errorKind: null,
    retryAt: null,
  }))
}
