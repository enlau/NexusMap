import { useLayoutEffect, useRef } from 'react'
import { useEditorSession } from '../../hooks/useEditorSelector'
import { WorldLayer } from './WorldLayer'
import { SelectionMarquee } from './SelectionMarquee'
export function CanvasViewport() {
  const ref = useRef<HTMLDivElement>(null),
    { controller } = useEditorSession()
  useLayoutEffect(() => {
    const element = ref.current
    return element ? controller.attach(element) : undefined
  }, [controller])
  return (
    <div
      ref={ref}
      tabIndex={0}
      className="canvas-viewport canvas-paper"
      role="region"
      aria-label="Mind map canvas"
      aria-describedby="canvas-instructions"
      data-testid="canvas-viewport"
    >
      <WorldLayer />
      <SelectionMarquee />
    </div>
  )
}
