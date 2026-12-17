import { useCallback } from 'react'
import { useEditorSession } from '../../hooks/useEditorSelector'
export function SelectionMarquee() {
  const { controller } = useEditorSession()
  const ref = useCallback(
    (element: HTMLDivElement | null) => controller.registerMarquee(element),
    [controller],
  )
  return (
    <div
      ref={ref}
      className="selection-marquee"
      data-testid="selection-marquee"
      aria-hidden="true"
    />
  )
}
