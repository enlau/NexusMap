import { createContext } from 'react'
import type { EditorSession } from './createEditorSession'
export const EditorContext = createContext<EditorSession | null>(null)
