import {
  Hand,
  MousePointer2,
  Plus,
  Redo2,
  Undo2,
  Trash2,
  Pencil,
} from 'lucide-react'
import { IconButton } from '@/shared/ui/IconButton'
import {
  useEditorSelector,
  useEditorSession,
  useUISelector,
} from '../../hooks/useEditorSelector'
import { rootId } from '../../model/invariants'
export function Toolbar() {
  const { controller, stores } = useEditorSession()
  const undo = useEditorSelector((state) => state.past.length > 0),
    redo = useEditorSelector((state) => state.future.length > 0)
  const root = useEditorSelector((state) => rootId(state.document)),
    selected = useUISelector((state) => state.selectedIds),
    tool = useUISelector((state) => state.tool)
  const id = [...selected][0]
  return (
    <div
      data-interactive
      className="chrome-panel canvas-toolbar absolute left-1/2 top-5 flex -translate-x-1/2 items-center gap-0.5 p-1"
      role="group"
      aria-label="Canvas tools"
    >
      <IconButton
        label="Select tool"
        aria-pressed={tool === 'select'}
        className={tool === 'select' ? 'bg-surface-raised' : ''}
        onClick={() => {
          controller.cancelGesture()
          stores.ui.setState({ tool: 'select' })
        }}
      >
        <MousePointer2 size={17} />
      </IconButton>
      <IconButton
        label="Pan tool"
        aria-pressed={tool === 'pan'}
        className={tool === 'pan' ? 'bg-surface-raised' : ''}
        onClick={() => {
          controller.cancelGesture()
          stores.ui.setState({ tool: 'pan' })
        }}
      >
        <Hand size={17} />
      </IconButton>
      <span className="mx-1 h-5 w-px bg-line" />
      <IconButton label="Add child" onClick={() => controller.createChild()}>
        <Plus size={18} />
      </IconButton>
      <IconButton
        label="Rename topic"
        disabled={selected.size !== 1}
        onClick={() => {
          if (id) controller.beginRename(id)
        }}
      >
        <Pencil size={16} />
      </IconButton>
      <IconButton
        label="Delete selected subtrees"
        disabled={![...selected].some((value) => value !== root)}
        onClick={controller.deleteSelected}
      >
        <Trash2 size={16} />
      </IconButton>
      <span className="mx-1 h-5 w-px bg-line" />
      <IconButton label="Undo" disabled={!undo} onClick={controller.undo}>
        <Undo2 size={17} />
      </IconButton>
      <IconButton label="Redo" disabled={!redo} onClick={controller.redo}>
        <Redo2 size={17} />
      </IconButton>
    </div>
  )
}
