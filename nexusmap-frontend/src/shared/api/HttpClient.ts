import { ApiError, type ApiErrorKind } from './ApiError'

type HttpOptions = Readonly<{
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
}>
type Dependencies = Readonly<{ fetch?: typeof fetch; cookie?: () => string }>

/** Cookie credentials stay in the browser; no bearer token or session storage. */
export class HttpClient {
  private readonly fetcher: typeof fetch
  private readonly cookie: () => string

  readonly origin: string

  constructor(origin: string, dependencies: Dependencies = {}) {
    this.origin = origin
    this.fetcher = dependencies.fetch ?? globalThis.fetch.bind(globalThis)
    this.cookie = dependencies.cookie ?? (() => document.cookie)
  }

  private csrfToken(): string | undefined {
    const value = this.cookie()
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith('XSRF-TOKEN='))
      ?.slice(11)
    try {
      return value ? decodeURIComponent(value) : undefined
    } catch {
      return undefined
    }
  }

  async csrf(signal?: AbortSignal): Promise<void> {
    await this.request('/sanctum/csrf-cookie', signal ? { signal } : {})
    if (!this.csrfToken()) {
      throw new ApiError(
        'unauthenticated',
        'Session cookies are unavailable. Open the frontend and API using the same hostname and enable cookies.',
      )
    }
  }

  async request(
    path: string,
    options: HttpOptions = {},
    refreshed = false,
  ): Promise<unknown> {
    if (!path.startsWith('/') || path.startsWith('//'))
      throw new Error('Expected an API-relative path.')
    const target = new URL(path, this.origin)
    if (target.origin !== new URL(this.origin).origin)
      throw new Error('Cross-origin API paths are forbidden.')
    const signal = options.signal
      ? AbortSignal.any([options.signal, AbortSignal.timeout(15_000)])
      : AbortSignal.timeout(15_000)
    const method = options.method ?? 'GET'
    const mutation = method !== 'GET'
    if (mutation && !this.csrfToken()) await this.csrf(options.signal)
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    }
    if (options.body !== undefined) headers['Content-Type'] = 'application/json'
    const csrfToken = this.csrfToken()
    if (mutation && csrfToken) headers['X-XSRF-TOKEN'] = csrfToken
    let response: Response
    try {
      response = await this.fetcher(target, {
        method,
        headers,
        credentials: 'include',
        cache: 'no-store',
        ...(options.body !== undefined
          ? { body: JSON.stringify(options.body) }
          : {}),
        signal,
      })
    } catch (error) {
      if (options.signal?.aborted) throw error
      throw new ApiError(
        'network',
        'Cannot reach the server. Your changes remain in this tab.',
      )
    }
    // A 419 rejects the mutation before application code runs; only this failure is replayed.
    if (response.status === 419 && mutation && !refreshed) {
      await this.csrf(options.signal)
      return this.request(path, options, true)
    }
    let body: unknown = null
    if (response.status !== 204) {
      try {
        body = await response.json()
      } catch {
        if (response.ok)
          throw new ApiError(
            'invalid-response',
            'The server returned an unreadable response.',
          )
      }
    }
    if (!response.ok) {
      const kinds: Partial<Record<number, ApiErrorKind>> = {
        401: 'unauthenticated',
        419: 'unauthenticated',
        403: 'forbidden',
        404: 'not-found',
        409: 'conflict',
        422: 'validation',
        429: 'rate-limit',
      }
      const kind = kinds[response.status] ?? 'server'
      const message =
        body &&
        typeof body === 'object' &&
        'message' in body &&
        typeof body.message === 'string'
          ? body.message
          : `The request failed (${response.status}).`
      const retryHeader = response.headers.get('Retry-After')
      const retryAfterMs =
        retryHeader === null
          ? null
          : /^\d+$/.test(retryHeader)
            ? Number(retryHeader) * 1000
            : Math.max(0, Date.parse(retryHeader) - Date.now())
      throw new ApiError(
        kind,
        message,
        response.status,
        Number.isFinite(retryAfterMs) ? retryAfterMs : null,
      )
    }
    return body
  }
}
