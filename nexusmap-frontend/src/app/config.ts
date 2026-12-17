import { z } from 'zod'

const originSchema = z.url().refine((value) => {
  const url = new URL(value)
  return (
    ['http:', 'https:'].includes(url.protocol) &&
    !url.username &&
    !url.password &&
    url.pathname === '/' &&
    !url.search &&
    !url.hash
  )
}, 'VITE_API_ORIGIN must be an HTTP(S) origin without credentials, path, query, or hash.')

export function parsePublicConfig(env: Readonly<{ VITE_API_ORIGIN?: string }>) {
  const apiOrigin = env.VITE_API_ORIGIN?.trim()
  return Object.freeze({
    apiOrigin: apiOrigin ? new URL(originSchema.parse(apiOrigin)).origin : null,
  })
}
export const config = parsePublicConfig(import.meta.env)
