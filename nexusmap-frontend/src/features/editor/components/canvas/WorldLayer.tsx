import { useCallback } from 'react'
import { useEditorSession } from '../../hooks/useEditorSelector'
import { NodeLayer } from './NodeLayer'
import { EdgeLayer } from './EdgeLayer'
export function WorldLayer() {
  const { controller } = useEditorSession()
  const ref = useCallback(
    (element: HTMLDivElement | null) => controller.registerWorld(element),
    [controller],
  )
  return (
    <div ref={ref} className="canvas-world" data-testid="world-layer">
      <EdgeLayer />
      <NodeLayer />
    </div>
  )
}
