import { z } from 'zod'
import { HttpClient } from './HttpClient'

const userResponse = z.object({
  data: z.object({ id: z.number().int(), name: z.string(), email: z.email() }),
})
export type SessionUser = z.infer<typeof userResponse>['data']
export function createAuthAdapter(http: HttpClient) {
  return {
    async me(signal?: AbortSignal): Promise<SessionUser> {
      return userResponse.parse(
        await http.request('/api/v1/auth/me', signal ? { signal } : {}),
      ).data
    },
    async login(email: string, password: string): Promise<SessionUser> {
      await http.csrf()
      return userResponse.parse(
        await http.request('/api/v1/auth/login', {
          method: 'POST',
          body: { email, password },
        }),
      ).data
    },
    async register(
      name: string,
      email: string,
      password: string,
    ): Promise<SessionUser> {
      await http.csrf()
      return userResponse.parse(
        await http.request('/api/v1/auth/register', {
          method: 'POST',
          body: { name, email, password, password_confirmation: password },
        }),
      ).data
    },
    async logout(): Promise<void> {
      await http.request('/api/v1/auth/logout', { method: 'POST' })
    },
  }
}
