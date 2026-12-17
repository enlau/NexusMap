import { createContext, useContext } from 'react'
import type { createAuthAdapter } from './auth'
export const AuthContext = createContext<ReturnType<
  typeof createAuthAdapter
> | null>(null)
export function useAuth() {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('Auth provider is missing.')
  return auth
}
