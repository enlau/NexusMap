export type ApiErrorKind =
  | 'not-found'
  | 'unauthenticated'
  | 'forbidden'
  | 'validation'
  | 'conflict'
  | 'network'
  | 'server'
  | 'unsupported'
  | 'invalid-response'
  | 'rate-limit'

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status: number | undefined
  readonly retryAfterMs: number | null

  constructor(
    kind: ApiErrorKind,
    message: string,
    status?: number,
    retryAfterMs: number | null = null,
  ) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = status
    this.retryAfterMs = retryAfterMs
  }
}
