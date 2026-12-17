import { describe, expect, it } from 'vitest'
import { createFixtureRepository } from './createFixtureRepository'

describe('fixture repository boundary', () => {
  it('loads a normalized, deeply frozen map without pretending to persist it', async () => {
    const repository = createFixtureRepository()
    const signal = new AbortController().signal
    const snapshot = await repository.load('demo', signal)
    const node = snapshot.document.nodesById.root
    expect(snapshot.document.nodeOrder).toEqual(['root'])
    expect(Object.isFrozen(snapshot.document)).toBe(true)
    expect(Object.isFrozen(node?.position)).toBe(true)
    expect(node?.size).toEqual({ width: 220, height: 72 })
    await expect(
      repository.save(
        {
          document: snapshot.document,
          baseRevision: snapshot.revision,
          mutationId: 'test',
        },
        signal,
      ),
    ).rejects.toMatchObject({ kind: 'unsupported' })
  })

  it('rejects absent maps and cancelled requests explicitly', async () => {
    const repository = createFixtureRepository()
    const controller = new AbortController()
    await expect(
      repository.load('missing', controller.signal),
    ).rejects.toMatchObject({ kind: 'not-found', status: 404 })
    controller.abort()
    await expect(
      repository.load('demo', controller.signal),
    ).rejects.toMatchObject({ name: 'AbortError' })
  })
})
