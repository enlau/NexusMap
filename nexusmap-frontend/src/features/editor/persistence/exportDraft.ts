import type { Document } from '../model/types'
export function exportDraft(document: Document): void {
  const url = URL.createObjectURL(
    new Blob(
      [JSON.stringify({ format: 'nexusmap-draft-v1', document }, null, 2)],
      { type: 'application/json' },
    ),
  )
  const anchor = window.document.createElement('a')
  anchor.href = url
  anchor.download = `nexusmap-${document.mapId}-draft.json`
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
