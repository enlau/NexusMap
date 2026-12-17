import type { Document } from '../model/types'
import { createDocumentStore } from './createDocumentStore'
import { createInteractionStore } from './createInteractionStore'
import { createUIStore } from './createUIStore'
import { createSyncStore } from './createSyncStore'
export function createEditorStores(document: Document) {
  return {
    document: createDocumentStore(document),
    interaction: createInteractionStore(),
    ui: createUIStore(),
    sync: createSyncStore(),
  }
}
export type EditorStores = ReturnType<typeof createEditorStores>
