import { useAutoGrowingTextarea } from '../../hooks/useAutoGrowingTextarea'
import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  useEditorSelector,
  useEditorSession,
  useUISelector,
} from '../../hooks/useEditorSelector'
function RenameDialog({
  id,
  label,
  content,
}: Readonly<{
  id: string
  label: string
  content?: string | null | undefined
}>) {
  const { controller } = useEditorSession(),
    [value, setValue] = useState(label),
    [body, setBody] = useState(content ?? '')
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useAutoGrowingTextarea(value)
  const bodyInput = useAutoGrowingTextarea(body)
  useLayoutEffect(() => {
    const element = dialog.current
    element?.showModal()
    input.current?.focus()
    input.current?.select()
    return () => {
      element?.close()
      controller.focusCanvas()
    }
  }, [controller, input])
  return createPortal(
    <dialog
      ref={dialog}
      className="rename-dialog m-auto w-[min(400px,calc(100vw-32px))] max-h-[calc(100dvh-32px)] overflow-y-auto rounded-panel border border-line bg-surface p-6 text-content shadow-panel backdrop:bg-content/20"
      aria-labelledby="rename-title"
      onCancel={(event) => {
        event.preventDefault()
        controller.cancelRename()
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          controller.rename(id, value, body)
        }}
      >
        <h2 id="rename-title" className="text-heading-sm font-normal">
          Name your topic
        </h2>
        <label className="mt-5 block text-body-sm" htmlFor="topic-label">
          Topic name
        </label>
        <textarea
          rows={1}
          ref={input}
          id="topic-label"
          autoComplete="off"
          value={value}
          maxLength={255}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing && event.key === 'Enter')
              event.preventDefault()
          }}
          className="mt-2 w-full resize-none overflow-hidden rounded-control border border-line bg-canvas px-3 py-2 text-body-sm"
        />
        <label className="mt-4 block text-body-sm" htmlFor="topic-content">
          Paragraph text (optional)
        </label>
        <textarea
          ref={bodyInput}
          id="topic-content"
          rows={2}
          value={body}
          maxLength={20_000}
          onChange={(event) => setBody(event.target.value)}
          className="mt-2 w-full resize-none overflow-hidden rounded-control border border-line bg-canvas px-3 py-2 text-body-sm"
        />
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={controller.cancelRename}
            className="rounded-control px-3 py-2 text-body-sm"
          >
            Cancel
          </button>
          <button
            disabled={!value.trim()}
            className="rounded-control bg-action px-4 py-2 text-body-sm text-on-action disabled:opacity-40"
          >
            Save name
          </button>
        </div>
      </form>
    </dialog>,
    document.body,
  )
}
export function NodeEditor() {
  const id = useUISelector((state) => state.editingId)
  const node = useEditorSelector((state) =>
    id ? state.document.nodesById[id] : undefined,
  )
  return id && node ? (
    <RenameDialog key={id} id={id} label={node.label} content={node.content} />
  ) : null
}
