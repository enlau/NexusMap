import { useContext } from 'react'
import { useStore } from 'zustand'
import { EditorContext } from '../state/editorContext'
import type { DocumentState } from '../state/createDocumentStore'
import type { InteractionState } from '../state/createInteractionStore'
import type { UIState } from '../state/createUIStore'
import type { SyncState } from '../state/createSyncStore'
export function useEditorSession() {
  const session = useContext(EditorContext)
  if (!session) throw new Error('EditorProvider is missing.')
  return session
}
export function useEditorSelector<T>(selector: (state: DocumentState) => T): T {
  return useStore(useEditorSession().stores.document, selector)
}
export function useInteractionSelector<T>(
  selector: (state: InteractionState) => T,
): T {
  return useStore(useEditorSession().stores.interaction, selector)
}
export function useUISelector<T>(selector: (state: UIState) => T): T {
  return useStore(useEditorSession().stores.ui, selector)
}
export function useSyncSelector<T>(selector: (state: SyncState) => T): T {
  return useStore(useEditorSession().stores.sync, selector)
}
