import { describe, expect, it, vi } from 'vitest'
import { HttpClient } from '@/shared/api/HttpClient'
import { createHttpMapRepository } from './createHttpMapRepository'
import { decodeSnapshot } from './mapCodec'
const id = '10000000-0000-4000-8000-000000000000'
const root = '20000000-0000-4000-8000-000000000000'
const data = {
  id,
  title: 'Map',
  description: null,
  revision: 1,
  nodes: [
    {
      id: root,
      mind_map_id: id,
      parent_id: null,
      title: 'Root',
      content: null,
      x: 0,
      y: 0,
      sort_order: 0,
      style: {},
    },
  ],
}
describe('HTTP map repository', () => {
  it('follows validated pagination without following untrusted next URLs', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({
          data: [data],
          meta: { current_page: 1, last_page: 2 },
          links: { next: 'https://untrusted.invalid' },
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          data: [{ ...data, id: root }],
          meta: { current_page: 2, last_page: 2 },
        }),
      )
    const repository = createHttpMapRepository(
      new HttpClient('http://127.0.0.1:8000', {
        fetch: fetcher,
        cookie: () => '',
      }),
    )
    expect(await repository.list(new AbortController().signal)).toHaveLength(2)
    expect(String(fetcher.mock.calls[1]?.[0])).toBe(
      'http://127.0.0.1:8000/api/v1/mind-maps?per_page=100&page=2',
    )
  })
  it('sends one complete snapshot with a numeric precondition and validates the acknowledgement', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ data: { id, revision: 2 } }))
      .mockResolvedValueOnce(Response.json({ data: { id, revision: 9 } }))
    const repository = createHttpMapRepository(
      new HttpClient('http://127.0.0.1:8000', {
        fetch: fetcher,
        cookie: () => 'XSRF-TOKEN=x',
      }),
    )
    const input = {
      document: decodeSnapshot({ data }).document,
      baseRevision: '1',
      mutationId: 'local-attempt',
    }
    expect(await repository.save(input, new AbortController().signal)).toEqual({
      revision: '2',
    })
    expect(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))).toMatchObject({
      expected_revision: 1,
      nodes: [{ id: root, parent_id: null, title: 'Root' }],
    })
    await expect(
      repository.save(input, new AbortController().signal),
    ).rejects.toMatchObject({ kind: 'invalid-response' })
  })
})
