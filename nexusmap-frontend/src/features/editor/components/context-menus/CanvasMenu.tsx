import { useEditorSession } from '../../hooks/useEditorSelector'
import { Info } from 'lucide-react'
export function CanvasMenu() {
  const { coordinator } = useEditorSession()
  return (
    <details data-interactive className="absolute right-5 top-20">
      <summary
        aria-label="Canvas help"
        className="icon-button cursor-pointer list-none text-muted [&::-webkit-details-marker]:hidden"
      >
        <Info size={18} />
      </summary>
      <div
        className="absolute right-0 mt-2 w-64 rounded-panel border border-line bg-surface p-5 text-body-sm shadow-panel"
        data-testid="preview-menu"
      >
        <h2 className="font-medium">Your canvas</h2>
        <p className="mt-2 text-muted">
          Drag topics. Shift-click to select more, or drag a box on the canvas.
          Hold Space to pan.
        </p>
        <p className="mt-3 text-muted">
          Ctrl/⌘ + wheel zooms. Tab adds a child, Enter renames, Delete removes
          a subtree. Ctrl/⌘ + Z undoes.
        </p>
        <p className="mt-3 font-mono text-[11px] text-muted">
          {coordinator
            ? 'Changes save automatically. If saving pauses, keep this tab open or download your draft.'
            : 'Local edits reset on reload. No data is sent to a server.'}
        </p>
      </div>
    </details>
  )
}
