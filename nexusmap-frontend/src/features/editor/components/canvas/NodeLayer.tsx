import { useInteractionSelector } from '../../hooks/useEditorSelector'
import { NodeShell } from '../nodes/NodeShell'
export function NodeLayer() {
  const ids = useInteractionSelector((state) => state.visibleNodeIds)
  return (
    <>
      {ids.map((id) => (
        <NodeShell key={id} id={id} />
      ))}
    </>
  )
}
