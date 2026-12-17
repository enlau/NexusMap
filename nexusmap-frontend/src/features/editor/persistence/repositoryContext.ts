import { createContext, useContext } from 'react'
import type { MapRepository } from './MapRepository'

export const RepositoryContext = createContext<MapRepository | null>(null)

export function useMapRepository(): MapRepository {
  const repository = useContext(RepositoryContext)
  if (!repository) throw new Error('MapRepository provider is missing.')
  return repository
}
