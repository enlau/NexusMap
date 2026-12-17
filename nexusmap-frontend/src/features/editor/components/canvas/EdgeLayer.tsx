import { memo, useCallback } from 'react'
import {
  useEditorSession,
  useInteractionSelector,
} from '../../hooks/useEditorSelector'
const EdgePath = memo(function EdgePath({ id }: Readonly<{ id: string }>) {
  const { controller } = useEditorSession()
  const ref = useCallback(
    (element: SVGPathElement | null) => controller.registerEdge(id, element),
    [controller, id],
  )
  return (
    <path
      ref={ref}
      data-edge-id={id}
      fill="none"
      stroke="var(--nm-edge)"
      strokeWidth={1.5}
      vectorEffect="non-scaling-stroke"
    />
  )
})
export function EdgeLayer() {
  const ids = useInteractionSelector((state) => state.visibleEdgeIds)
  return (
    <svg className="edge-layer" aria-hidden="true" data-testid="edge-layer">
      {ids.map((id) => (
        <EdgePath key={id} id={id} />
      ))}
    </svg>
  )
}
