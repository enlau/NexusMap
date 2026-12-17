import { useEffect, useState, type ReactNode } from 'react'
import type { Document } from './model/types'
import { createEditorSession } from './state/createEditorSession'
import { SaveCoordinator } from './persistence/saveCoordinator'
import { useMapRepository } from './persistence/repositoryContext'
import { EditorContext } from './state/editorContext'

/** Keyed by map ID. Four stores and one inert controller share one session lifetime. */
export function EditorProvider({
  document,
  children,
  revision,
}: Readonly<{ document: Document; children: ReactNode; revision?: string }>) {
  const repository = useMapRepository()
  const [session] = useState(() => {
    const base = createEditorSession(document)
    return {
      ...base,
      coordinator:
        revision && !revision.startsWith('fixture-')
          ? new SaveCoordinator(base.stores, repository, revision)
          : null,
    }
  })
  useEffect(() => session.coordinator?.start(), [session])
  return (
    <EditorContext.Provider value={session}>{children}</EditorContext.Provider>
  )
}
