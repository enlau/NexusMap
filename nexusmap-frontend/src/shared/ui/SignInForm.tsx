import { useState } from 'react'
import { useAuth } from '@/shared/api/apiContext'

export function SignInForm({ onSuccess }: Readonly<{ onSuccess: () => void }>) {
  const auth = useAuth()
  const [register, setRegister] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <form
      className="mx-auto w-full max-w-sm space-y-4 rounded-panel border border-line bg-surface p-6 text-content"
      onSubmit={async (event) => {
        event.preventDefault()
        const form = event.currentTarget
        const data = new FormData(form)
        setBusy(true)
        setError(null)
        try {
          const email = String(data.get('email')),
            password = String(data.get('password'))
          if (register)
            await auth.register(String(data.get('name')), email, password)
          else await auth.login(email, password)
          form.reset()
          onSuccess()
        } catch (failure) {
          setError(
            failure instanceof Error ? failure.message : 'Sign-in failed.',
          )
        } finally {
          setBusy(false)
        }
      }}
    >
      <h2 className="text-heading font-normal">
        {register ? 'Create an account' : 'Sign in to your maps'}
      </h2>
      {register && (
        <label className="block text-body-sm">
          Name
          <input
            required
            name="name"
            autoComplete="name"
            maxLength={255}
            className="mt-1 w-full rounded-control border border-line bg-canvas p-2"
          />
        </label>
      )}
      <label className="block text-body-sm">
        Email
        <input
          required
          name="email"
          type="email"
          autoComplete="username"
          className="mt-1 w-full rounded-control border border-line bg-canvas p-2"
        />
      </label>
      <label className="block text-body-sm">
        Password
        <input
          required
          name="password"
          type="password"
          minLength={register ? 12 : 1}
          autoComplete={register ? 'new-password' : 'current-password'}
          className="mt-1 w-full rounded-control border border-line bg-canvas p-2"
        />
      </label>
      {register && (
        <p className="text-body-sm text-muted">
          Use at least 12 characters with uppercase, lowercase, a number, and a
          symbol.
        </p>
      )}
      {error && (
        <p role="alert" className="text-body-sm">
          {error}
        </p>
      )}
      <button
        disabled={busy}
        className="rounded-control bg-action px-4 py-2 text-on-action disabled:opacity-50"
      >
        {busy ? 'Connecting…' : register ? 'Create account' : 'Sign in'}
      </button>
      <button
        type="button"
        disabled={busy}
        className="block text-body-sm underline"
        onClick={() => {
          setRegister(!register)
          setError(null)
        }}
      >
        {register ? 'Already have an account? Sign in' : 'Create an account'}
      </button>
    </form>
  )
}
