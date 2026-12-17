import {
  useEditorSelector,
  useEditorSession,
} from '../../hooks/useEditorSelector'
export function NodeOutline() {
  const map = useEditorSelector((state) => state.document),
    { controller } = useEditorSession()
  return (
    <details
      data-interactive
      className="absolute left-5 top-20 max-w-[calc(100%-40px)]"
    >
      <summary className="chrome-panel cursor-pointer px-3 py-2 text-eyebrow">
        Topics ({map.nodeOrder.length})
      </summary>
      <nav
        className="chrome-panel mt-2 max-h-64 w-56 overflow-auto p-2 shadow-panel"
        aria-label="Topic outline"
      >
        <ul>
          {map.nodeOrder.map((id) => (
            <li key={id}>
              <button
                onClick={() => controller.focusNode(id)}
                className="w-full truncate rounded-control px-3 py-2 text-left text-body-sm hover:bg-surface-raised"
              >
                {map.nodesById[id]?.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </details>
  )
}
