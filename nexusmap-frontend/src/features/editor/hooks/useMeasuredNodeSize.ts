import { useLayoutEffect, type RefObject } from 'react'
import type { MapNode, Size } from '../model/types'
import { useEditorSession } from './useEditorSelector'

/** Observe intrinsic card border-box size in world units, never transformed client pixels. */
export function useMeasuredNodeSize(
  id: string,
  node: MapNode | undefined,
  ref: RefObject<HTMLDivElement | null>,
): void {
  const store = useEditorSession().stores.document
  const label = node?.label,
    content = node?.content,
    width = node?.size.width,
    height = node?.size.height

  useLayoutEffect(() => {
    const element = ref.current
    if (!element || width === undefined) return
    let frame = 0
    let active = true
    let pending: Size | undefined
    const commit = () => {
      frame = 0
      if (!active || !element.isConnected) return
      const current = store.getState().document.nodesById[id]
      if (
        !current ||
        current.label !== label ||
        current.content !== content ||
        current.size.width !== width
      )
        return
      // Initial measurement also works before the observer's first delivery.
      if (!pending) {
        const css = getComputedStyle(element)
        pending = {
          width: Number.parseFloat(css.width),
          height: Number.parseFloat(css.height),
        }
      }
      store.getState().updateNodeSize(id, pending)
      pending = undefined
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(commit)
    }
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.borderBoxSize[0]
      if (box) pending = { width: box.inlineSize, height: box.blockSize }
      schedule()
    })
    observer.observe(element, { box: 'border-box' })
    schedule()
    return () => {
      active = false
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [id, label, content, width, height, ref, store])
}
