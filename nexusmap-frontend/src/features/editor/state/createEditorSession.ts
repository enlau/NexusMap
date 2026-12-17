import type { SaveCoordinator } from '../persistence/saveCoordinator'
import type { Document } from '../model/types'
import { createEditorStores } from './createEditorStores'
import { CanvasController } from '../runtime/CanvasController'
export function createEditorSession(document: Document) {
  const stores = createEditorStores(document)
  return { stores, controller: new CanvasController(stores) }
}
export type EditorSession = ReturnType<typeof createEditorSession> & {
  coordinator?: SaveCoordinator | null
}
