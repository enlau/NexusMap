import { useMeasuredNodeSize } from '../../hooks/useMeasuredNodeSize'
import { memo, useCallback, useRef } from 'react'
import {
  useEditorSelector,
  useEditorSession,
  useUISelector,
} from '../../hooks/useEditorSelector'
import { NodeCard } from './NodeCard'
/** React owns content/dimensions; only the controller writes transform. */
export const NodeShell = memo(function NodeShell({
  id,
}: Readonly<{ id: string }>) {
  const { controller } = useEditorSession()
  const node = useEditorSelector((state) => state.document.nodesById[id])
  const card = useRef<HTMLDivElement>(null)
  useMeasuredNodeSize(id, node, card)
  const selected = useUISelector((state) => state.selectedIds.has(id))
  const ref = useCallback(
    (element: HTMLDivElement | null) => controller.registerNode(id, element),
    [controller, id],
  )
  if (!node) return null
  return (
    <div
      ref={ref}
      onDoubleClick={(event) => {
        event.stopPropagation()
        controller.beginRename(id)
      }}
      className="node-shell"
      data-node-id={id}
      data-selected={selected}
      role="button"
      tabIndex={-1}
      aria-pressed={selected}
      aria-label={`Topic: ${node.label}`}
      style={{ width: node.size.width, height: node.size.height }}
    >
      <NodeCard
        ref={card}
        label={node.label}
        content={node.content}
        colorTheme={node.colorTheme}
      />
    </div>
  )
})
