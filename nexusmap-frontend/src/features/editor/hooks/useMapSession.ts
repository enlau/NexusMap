import { createFixtureRepository } from '../fixtures/createFixtureRepository'
import { useQuery } from '@tanstack/react-query'
import { useMapRepository } from '../persistence/repositoryContext'

export function useMapSession(mapId: string) {
  const remote = useMapRepository()
  const repository = ['demo', 'large', 'crossing'].includes(mapId)
    ? createFixtureRepository()
    : remote
  return useQuery({
    queryKey: ['maps', 'detail', mapId],
    queryFn: ({ signal }) => repository.load(mapId, signal),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  })
}
