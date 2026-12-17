import { useQuery } from '@tanstack/react-query'
import { useMapRepository } from '@/features/editor/persistence'

export function useMaps() {
  const repository = useMapRepository()
  return useQuery({
    queryKey: ['maps', 'list'],
    queryFn: ({ signal }) => repository.list(signal),
    staleTime: 60_000,
  })
}
