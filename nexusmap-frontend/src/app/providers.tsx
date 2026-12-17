import { createHttpMapRepository } from '@/features/editor/persistence/createHttpMapRepository'
import { HttpClient } from '@/shared/api/HttpClient'
import { createAuthAdapter } from '@/shared/api/auth'
import { AuthContext } from '@/shared/api/apiContext'
import { config } from './config'
import { useState, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RepositoryContext } from '@/features/editor/persistence'

export function Providers({ children }: Readonly<{ children: ReactNode }>) {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  )
  const [http] = useState(
    () => new HttpClient(config.apiOrigin ?? 'http://127.0.0.1:8000'),
  )
  const [auth] = useState(() => createAuthAdapter(http))
  const [repository] = useState(() => createHttpMapRepository(http))
  return (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={auth}>
        <RepositoryContext.Provider value={repository}>
          {children}
        </RepositoryContext.Provider>
      </AuthContext.Provider>
    </QueryClientProvider>
  )
}
