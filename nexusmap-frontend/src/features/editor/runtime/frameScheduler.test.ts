import { expect, it } from 'vitest'
import { createFrameScheduler } from './frameScheduler'
it('coalesces input, flushes the latest position before commit, and cancels pending work', () => {
  let next = 0,
    position = 0,
    painted = -1
  const callbacks = new Map<number, FrameRequestCallback>()
  const scheduler = createFrameScheduler(
    () => {
      painted = position
    },
    {
      request: (callback) => {
        callbacks.set(++next, callback)
        return next
      },
      cancel: (id) => {
        callbacks.delete(id)
      },
    },
  )
  position = 10
  scheduler.request()
  position = 20
  scheduler.request()
  expect(callbacks.size).toBe(1)
  position = 30
  scheduler.flush()
  expect(painted).toBe(30)
  expect(callbacks.size).toBe(0)
  scheduler.request()
  scheduler.cancel()
  expect(callbacks.size).toBe(0)
})
