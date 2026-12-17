import { useLayoutEffect, useRef } from 'react'

/** Reset before reading scrollHeight so deleting paragraphs shrinks the field too. */
export function useAutoGrowingTextarea(value: string) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const grow = () => {
      const css = getComputedStyle(element)
      element.style.height = '0px'
      element.style.height = `${element.scrollHeight + Number.parseFloat(css.borderTopWidth) + Number.parseFloat(css.borderBottomWidth)}px`
    }
    grow()
    let lastWidth = element.getBoundingClientRect().width
    const observer = new ResizeObserver(() => {
      const width = element.getBoundingClientRect().width
      if (width !== lastWidth) {
        lastWidth = width
        grow()
      }
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [value])
  return ref
}
