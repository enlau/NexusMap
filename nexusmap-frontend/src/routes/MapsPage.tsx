import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { MapCard, useMaps } from '@/features/maps'
import { useMapRepository } from '@/features/editor/persistence'
import { BrandMark } from '@/shared/ui/BrandMark'
import { PageState } from '@/shared/ui/PageState'
import { SignInForm } from '@/shared/ui/SignInForm'
import { ApiError } from '@/shared/api/ApiError'
import { useAuth } from '@/shared/api/apiContext'

export function MapsPage() {
  const auth = useAuth()
  const maps = useMaps(),
    repository = useMapRepository(),
    navigate = useNavigate(),
    cache = useQueryClient()
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null)
  if (maps.isPending)
    return (
      <PageState
        title="Opening your maps…"
        message="A little space for your next thought."
      />
    )
  if (maps.isError)
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-canvas p-6 text-content">
        {maps.error instanceof ApiError &&
        maps.error.kind === 'unauthenticated' ? (
          <SignInForm
            onSuccess={() => {
              cache.removeQueries({ queryKey: ['maps', 'detail'] })
              void maps.refetch()
            }}
          />
        ) : (
          <>
            <p role="alert">{maps.error.message}</p>
            <button
              className="underline"
              onClick={() => {
                void maps.refetch()
              }}
            >
              Retry connection
            </button>
          </>
        )}
        <Link className="text-body-sm underline" to="/maps/demo">
          Try the local demo
        </Link>
      </main>
    )
  return (
    <main className="min-h-dvh bg-canvas px-6 py-8 text-content sm:px-12">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-lg">
          <BrandMark />
          <span>NexusMap</span>
        </div>
        <button
          className="text-body-sm underline"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await auth.logout()
              cache.clear()
              void maps.refetch()
            } catch (failure) {
              setError(
                failure instanceof Error ? failure.message : 'Sign out failed.',
              )
            } finally {
              setBusy(false)
            }
          }}
        >
          Sign out
        </button>
      </div>
      <div className="mx-auto max-w-5xl py-16 sm:py-24">
        <p className="font-mono text-eyebrow uppercase tracking-widest text-muted">
          Your workspace
        </p>
        <h1 className="mt-4 text-heading-lg font-normal">Ideas begin here.</h1>
        <p className="mt-4 text-body-sm text-muted">
          A quiet place to see the bigger picture.
        </p>
        <form
          className="mt-8 flex flex-wrap gap-3"
          onSubmit={async (event) => {
            event.preventDefault()
            const title = String(
              new FormData(event.currentTarget).get('title'),
            ).trim()
            if (!repository.create || !title) return
            setBusy(true)
            setError(null)
            try {
              const snapshot = await repository.create(
                title,
                AbortSignal.timeout(15_000),
              )
              await cache.invalidateQueries({ queryKey: ['maps', 'list'] })
              void navigate(`/maps/${snapshot.document.mapId}`)
            } catch (failure) {
              setError(
                failure instanceof Error
                  ? failure.message
                  : 'Map creation could not be confirmed. Refresh the list before retrying.',
              )
            } finally {
              setBusy(false)
            }
          }}
        >
          <input
            aria-label="New map title"
            name="title"
            required
            maxLength={255}
            placeholder="Name your next idea"
            className="rounded-control border border-line bg-surface px-4 py-3 text-body-sm"
          />
          <button
            disabled={busy}
            className="rounded-control bg-action px-4 py-3 text-body-sm text-on-action disabled:opacity-50"
          >
            {busy ? 'Connecting…' : 'Create map'}
          </button>
        </form>
        {error && (
          <p role="alert" className="mt-4 text-body-sm">
            {error}
          </p>
        )}
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {maps.data.map((map) => (
            <MapCard key={map.id} map={map} />
          ))}
        </div>
        {!maps.data.length && (
          <p className="mt-8 text-muted">
            Your first map starts with one idea.
          </p>
        )}
      </div>
    </main>
  )
}
