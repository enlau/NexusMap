export type FrameClock = Readonly<{
  request: (callback: FrameRequestCallback) => number
  cancel: (id: number) => void
}>
/** Coalesces input; flush on pointerup before committing the gesture. */
export function createFrameScheduler(
  callback: () => void,
  clock: FrameClock = {
    request: (fn) => requestAnimationFrame(fn),
    cancel: (id) => cancelAnimationFrame(id),
  },
) {
  let pending: number | null = null
  return {
    request() {
      if (pending === null)
        pending = clock.request(() => {
          pending = null
          callback()
        })
    },
    flush() {
      if (pending !== null) {
        clock.cancel(pending)
        pending = null
        callback()
      }
    },
    cancel() {
      if (pending !== null) clock.cancel(pending)
      pending = null
    },
  }
}
