import { PersistenceNotice } from './overlays/PersistenceNotice'
import { useEditorSession } from '../hooks/useEditorSelector'
import { ArrowLeft, ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router'
import { BrandMark } from '@/shared/ui/BrandMark'
import { CanvasViewport } from './canvas/CanvasViewport'
import { CanvasMenu } from './context-menus/CanvasMenu'
import { Toolbar } from './overlays/Toolbar'
import { ZoomControls } from './overlays/ZoomControls'
import { NodeEditor } from './nodes/NodeEditor'
import { NodeMenu } from './context-menus/NodeMenu'
import { NodeOutline } from './overlays/NodeOutline'
import { EditorStatus } from './overlays/EditorStatus'
import { SaveStatus } from './overlays/SaveStatus'

export function EditorSurface({
  title,
}: Readonly<{ title?: string | undefined }> = {}) {
  const { coordinator } = useEditorSession()
  return (
    <main className="editor-layout bg-canvas text-content">
      <header className="flex min-h-18 shrink-0 items-center justify-between gap-4 border-b border-line px-5 sm:px-8">
        <div className="flex min-w-0 items-center gap-4 sm:gap-6">
          <Link
            to="/maps"
            aria-label="Back to maps"
            className="flex shrink-0 items-center gap-3"
          >
            <BrandMark />
            <span className="hidden text-lg tracking-tight sm:inline">
              NexusMap
            </span>
          </Link>
          <span className="h-5 w-px shrink-0 bg-line" aria-hidden="true" />
          <div className="min-w-0">
            <p className="truncate text-body-sm">
              {title ?? 'A space for ideas'}
            </p>
            <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
              {coordinator
                ? 'Private map · autosave on'
                : 'Local · resets on reload'}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-6">
          <span className="inline">
            <SaveStatus />
          </span>
          <button
            type="button"
            disabled
            title="Sharing is not available in this preview"
            className="flex items-center gap-2 rounded-control border border-line px-3 py-2 text-eyebrow text-muted disabled:opacity-50"
          >
            Share <ArrowUpRight size={14} aria-hidden="true" />
          </button>
        </div>
      </header>
      <PersistenceNotice />
      <section className="editor-stage" aria-label="Editor workspace">
        <CanvasViewport />
        <div className="canvas-overlays" data-testid="overlay-root">
          <Toolbar />
          <CanvasMenu />
          <NodeOutline />
          <p id="canvas-instructions" className="sr-only">
            Drag to move. Shift-click or drag a selection box to select multiple
            topics. Hold Space to pan. Use the topic outline to navigate by
            keyboard.
          </p>
          <div className="absolute bottom-20 left-5 flex items-center gap-5 font-mono text-[11px] text-muted sm:bottom-7 sm:left-6">
            <Link
              data-interactive
              to="/maps"
              className="hidden items-center gap-2 hover:text-content sm:inline-flex"
            >
              <ArrowLeft size={13} aria-hidden="true" />
              All maps
            </Link>
            <span
              className="hidden h-3 w-px bg-line sm:block"
              aria-hidden="true"
            />
            <EditorStatus />
          </div>
          <ZoomControls />
        </div>
        <NodeEditor />
        <NodeMenu />
      </section>
    </main>
  )
}
