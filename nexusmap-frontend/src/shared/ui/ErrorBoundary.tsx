import { Component, type ErrorInfo, type ReactNode } from 'react'

type Props = Readonly<{ children: ReactNode }>
type State = Readonly<{ failed: boolean }>

export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false }
  static getDerivedStateFromError(): State {
    return { failed: true }
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('NexusMap render error', error, info.componentStack)
  }
  render() {
    if (this.state.failed)
      return (
        <main className="flex min-h-dvh items-center justify-center bg-canvas p-8 text-content">
          <div role="alert">
            <h1 className="text-heading">The workspace could not open.</h1>
            <p className="mt-3 text-muted">Reload to try again.</p>
            <a href="/maps" className="mt-6 inline-block underline">
              Return to maps
            </a>
          </div>
        </main>
      )
    return this.props.children
  }
}
