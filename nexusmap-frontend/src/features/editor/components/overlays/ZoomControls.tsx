import { Maximize, Minus, Plus } from 'lucide-react'
import { IconButton } from '@/shared/ui/IconButton'
import {
  useEditorSession,
  useInteractionSelector,
} from '../../hooks/useEditorSelector'
import { GEOMETRY } from '../../engine/geometryConfig'
export function ZoomControls() {
  const { controller } = useEditorSession(),
    zoom = useInteractionSelector((state) => state.camera.zoom)
  return (
    <div
      data-interactive
      className="chrome-panel absolute bottom-5 right-5 flex items-center gap-1 p-1"
      role="group"
      aria-label="Zoom controls"
    >
      <IconButton
        label="Zoom out"
        disabled={zoom <= GEOMETRY.minZoom}
        onClick={() => controller.zoom(1 / 1.25)}
      >
        <Minus size={16} />
      </IconButton>
      <span
        className="min-w-12 text-center font-mono text-eyebrow"
        aria-label={`Zoom: ${Math.round(zoom * 100)} percent`}
      >
        {Math.round(zoom * 100)}%
      </span>
      <IconButton
        label="Zoom in"
        disabled={zoom >= GEOMETRY.maxZoom}
        onClick={() => controller.zoom(1.25)}
      >
        <Plus size={16} />
      </IconButton>
      <span className="mx-1 h-5 w-px bg-line" />
      <IconButton label="Fit map" onClick={controller.fit}>
        <Maximize size={15} />
      </IconButton>
    </div>
  )
}
