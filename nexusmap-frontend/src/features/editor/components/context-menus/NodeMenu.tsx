import { Check, RotateCcw } from 'lucide-react'
import { NODE_COLOR_THEMES } from '../../model/nodeColorThemes'
import { useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import {
  useEditorSelector,
  useEditorSession,
  useUISelector,
} from '../../hooks/useEditorSelector'
import { rootId } from '../../model/invariants'
export function NodeMenu() {
  const menu = useUISelector((state) => state.contextMenu),
    { controller, stores } = useEditorSession()
  const node = useEditorSelector((state) =>
    menu?.nodeId ? state.document.nodesById[menu.nodeId] : undefined,
  )
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const element = ref.current
    if (!menu || !element) return
    const rect = element.getBoundingClientRect()
    element.style.left = `${Math.max(8, Math.min(menu.client.x, window.innerWidth - rect.width - 8))}px`
    element.style.top = `${Math.max(8, Math.min(menu.client.y, window.innerHeight - rect.height - 8))}px`
    element.querySelector<HTMLButtonElement>('button')?.focus()
    const close = (event: PointerEvent) => {
      if (event.target instanceof Node && !element.contains(event.target))
        controller.closeMenu()
    }
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [menu, controller])
  if (!menu) return null
  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label="Topic actions"
      className="fixed z-50 w-52 rounded-control border border-line bg-surface p-1 shadow-panel"
      onKeyDown={(event) => {
        const buttons = [
          ...(ref.current?.querySelectorAll<HTMLButtonElement>(
            'button:not(:disabled)',
          ) ?? []),
        ]
        if (event.key === 'Escape' || event.key === 'Tab') {
          event.preventDefault()
          controller.closeMenu()
        }
        if (
          [
            'ArrowDown',
            'ArrowUp',
            'ArrowLeft',
            'ArrowRight',
            'Home',
            'End',
          ].includes(event.key)
        ) {
          event.preventDefault()
          const index = buttons.indexOf(
              document.activeElement as HTMLButtonElement,
            ),
            offset =
              event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1
          const next =
            event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? buttons.length - 1
                : (index + offset + buttons.length) % buttons.length
          buttons[next]?.focus()
        }
      }}
    >
      <button
        role="menuitem"
        className="menu-action"
        onClick={() =>
          controller.createChild(
            menu.nodeId ?? rootId(stores.document.getState().document),
            menu.nodeId ? undefined : menu.world,
          )
        }
      >
        {menu.nodeId ? 'Add child' : 'Add topic here'}
      </button>
      {menu.nodeId && (
        <>
          <button
            role="menuitem"
            className="menu-action"
            onClick={() => {
              if (menu.nodeId) controller.beginRename(menu.nodeId)
            }}
          >
            Rename
          </button>
          <div
            role="group"
            aria-label="Topic color"
            className="border-y border-line px-2 py-3"
          >
            <p className="mb-2 text-eyebrow text-muted">Topic color</p>
            <div className="flex items-center gap-1.5">
              {NODE_COLOR_THEMES.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  role="menuitemradio"
                  aria-label={theme.label}
                  aria-checked={node?.colorTheme === theme.id}
                  title={theme.label}
                  className="node-color-dot"
                  style={{
                    backgroundColor: theme.background,
                    color: theme.foreground,
                  }}
                  onClick={() => {
                    if (menu.nodeId)
                      controller.setNodeColor(menu.nodeId, theme.id)
                  }}
                >
                  {node?.colorTheme === theme.id && (
                    <Check size={14} aria-hidden="true" />
                  )}
                </button>
              ))}
              <button
                type="button"
                role="menuitemradio"
                aria-label="System skin"
                aria-checked={!node?.colorTheme}
                title="System skin — follow the app theme"
                className="node-color-dot bg-surface text-content"
                onClick={() => {
                  if (menu.nodeId) controller.setNodeColor(menu.nodeId, null)
                }}
              >
                {!node?.colorTheme ? (
                  <Check size={14} aria-hidden="true" />
                ) : (
                  <RotateCcw size={12} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
          <button
            role="menuitem"
            className="menu-action"
            disabled={
              menu.nodeId === rootId(stores.document.getState().document)
            }
            onClick={controller.deleteSelected}
          >
            Delete subtree
          </button>
        </>
      )}
      <button
        role="menuitem"
        className="menu-action"
        onClick={controller.closeMenu}
      >
        Close
      </button>
    </div>,
    document.body,
  )
}
