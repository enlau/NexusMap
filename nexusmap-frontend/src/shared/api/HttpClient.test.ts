import { describe, expect, it, vi } from 'vitest'
import { HttpClient } from './HttpClient'

describe('credentialed HTTP', () => {
  it('bootstraps and decodes the latest CSRF cookie for every mutation', async () => {
    let cookie = ''
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (url) => {
      if (String(url).endsWith('csrf-cookie')) {
        cookie = 'XSRF-TOKEN=first%2Btoken%3D'
        return new Response(null, { status: 204 })
      }
      return Response.json({ data: {} })
    })
    const http = new HttpClient('http://127.0.0.1:8000', {
      fetch: fetcher,
      cookie: () => cookie,
    })
    await http.request('/api/v1/maps', { method: 'POST', body: { title: 'A' } })
    expect(fetcher.mock.calls[1]?.[1]).toMatchObject({
      credentials: 'include',
      headers: { 'X-XSRF-TOKEN': 'first+token=', Accept: 'application/json' },
    })
    cookie = 'XSRF-TOKEN=rotated%3D'
    await http.request('/api/v1/maps', { method: 'PATCH', body: {} })
    expect(fetcher.mock.calls[2]?.[1]?.headers).toMatchObject({
      'X-XSRF-TOKEN': 'rotated=',
    })
  })
  it('refreshes and retries a rejected CSRF request only once', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({ message: 'Expired' }, { status: 419 }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        Response.json({ message: 'Still expired' }, { status: 419 }),
      )
    const http = new HttpClient('http://127.0.0.1:8000', {
      fetch: fetcher,
      cookie: () => 'XSRF-TOKEN=x',
    })
    await expect(
      http.request('/api/v1/maps', { method: 'POST' }),
    ).rejects.toMatchObject({ kind: 'unauthenticated', status: 419 })
    expect(fetcher).toHaveBeenCalledTimes(3)
  })
  it.each([
    [401, 'unauthenticated'],
    [403, 'forbidden'],
    [404, 'not-found'],
    [409, 'conflict'],
    [422, 'validation'],
    [429, 'rate-limit'],
    [500, 'server'],
  ])('classifies %s without replaying a mutation', async (status, kind) => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        Response.json(
          { message: 'Rejected' },
          { status: Number(status), headers: { 'Retry-After': '2' } },
        ),
      )
    const http = new HttpClient('http://127.0.0.1:8000', {
      fetch: fetcher,
      cookie: () => 'XSRF-TOKEN=x',
    })
    await expect(
      http.request('/api/v1/maps', { method: 'PATCH' }),
    ).rejects.toMatchObject({ kind, status, retryAfterMs: 2000 })
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
  it('does not replay a network failure and rejects malformed successful JSON', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError('Offline'))
      .mockResolvedValueOnce(new Response('not-json'))
    const http = new HttpClient('http://127.0.0.1:8000', {
      fetch: fetcher,
      cookie: () => 'XSRF-TOKEN=x',
    })
    await expect(
      http.request('/api/v1/maps', { method: 'PATCH' }),
    ).rejects.toMatchObject({ kind: 'network' })
    expect(fetcher).toHaveBeenCalledTimes(1)
    await expect(http.request('/api/v1/maps')).rejects.toMatchObject({
      kind: 'invalid-response',
    })
  })
})
