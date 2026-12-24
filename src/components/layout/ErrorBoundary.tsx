import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'

type Props = { children: ReactNode }
type State = { error: Error | null }

/** Shows a message instead of a blank page when something below it throws while rendering. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled render error:', error, info.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children

    return (
      <div className="grid min-h-[70dvh] place-items-center p-6">
        <div className="w-full max-w-md">
          <h1 className="text-xl font-semibold">This page didn't load</h1>
          <p className="mt-1 text-sm text-muted">
            Reload to try again. If it keeps happening, send this line to the team:
          </p>
          <pre className="mt-3 overflow-x-auto rounded-lg bg-surface-2 p-3 font-mono text-2xs">{error.message}</pre>
          <Button variant="primary" className="mt-4" onClick={() => window.location.reload()}>
            Reload
          </Button>
        </div>
      </div>
    )
  }
}
