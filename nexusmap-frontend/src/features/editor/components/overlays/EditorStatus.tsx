import { useEditorSelector, useUISelector } from '../../hooks/useEditorSelector'
export function EditorStatus() {
  const count = useEditorSelector((state) => state.document.nodeOrder.length),
    selected = useUISelector((state) => state.selectedIds.size),
    announcement = useUISelector((state) => state.announcement)
  return (
    <>
      <span
        className="font-mono text-[11px] text-muted"
        data-testid="selection-status"
      >
        {count} topics · {selected} selected
      </span>
      <span className="sr-only" aria-live="polite" role="status">
        {announcement}
      </span>
    </>
  )
}
