import { Link } from 'react-router'

export function PageState({
  title,
  message,
  error = false,
}: Readonly<{ title: string; message: string; error?: boolean }>) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas p-8 text-content">
      <div className="max-w-md" role={error ? 'alert' : 'status'}>
        <p className="mb-4 font-mono text-eyebrow uppercase tracking-widest text-muted">
          NexusMap
        </p>
        <h1 className="text-heading-lg font-normal">{title}</h1>
        <p className="mt-4 text-body-sm text-muted">{message}</p>
        {error && (
          <Link
            to="/maps"
            className="mt-8 inline-flex rounded-control bg-action px-4 py-3 text-body-sm text-on-action"
          >
            Back to maps →
          </Link>
        )}
      </div>
    </main>
  )
}
