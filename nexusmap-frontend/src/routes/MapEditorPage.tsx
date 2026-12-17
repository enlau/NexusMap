import { ApiError } from '@/shared/api/ApiError'
import { SignInForm } from '@/shared/ui/SignInForm'
import { useQueryClient } from '@tanstack/react-query'
import { useParams } from 'react-router'
import { EditorProvider, EditorSurface, useMapSession } from '@/features/editor'
import { PageState } from '@/shared/ui/PageState'

export default function MapEditorPage() {
  const queryClient = useQueryClient()
  const { mapId = '' } = useParams<'mapId'>()
  const session = useMapSession(mapId)
  if (session.isPending)
    return (
      <PageState
        title="Opening your canvas…"
        message="A fresh perspective is on its way."
      />
    )
  if (
    session.isError &&
    session.error instanceof ApiError &&
    session.error.kind === 'unauthenticated'
  )
    return (
      <main className="flex min-h-dvh items-center bg-canvas p-6">
        <SignInForm
          onSuccess={() => {
            queryClient.removeQueries({ queryKey: ['maps', 'list'] })
            void session.refetch()
          }}
        />
      </main>
    )
  if (session.isError)
    return (
      <PageState
        error
        title="Map unavailable"
        message={session.error.message}
      />
    )
  return (
    <EditorProvider
      key={mapId}
      document={session.data.document}
      revision={session.data.revision}
    >
      <EditorSurface title={session.data.title} />
    </EditorProvider>
  )
}
