import { Component, useEffect, type ErrorInfo, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { isMissingFile, reloadWhenReady } from '@/lib/missingFile'
import { Loading } from './Loading'

type Props = { children: ReactNode }
type State = { error: Error | null; gaveUp: boolean }

function Reloading({ onGiveUp }: { onGiveUp: () => void }) {
  useEffect(() => reloadWhenReady(onGiveUp), [])
  return <Loading />
}

/**
 * Shows a message instead of a blank page when something below it throws while rendering. If that is only a file of
 * the site that didn't arrive, it reloads first. Give it a `key`, so that moving on stops that.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, gaveUp: false }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled render error:', error, info.componentStack)
  }

  render() {
    const { error, gaveUp } = this.state
    if (!error) return this.props.children
    if (isMissingFile(error) && !gaveUp) return <Reloading onGiveUp={() => this.setState({ gaveUp: true })} />

    return (
      <div className="grid min-h-[70dvh] grid-cols-1 place-items-center p-6">
        <div className="w-full max-w-md">
          <h1 className="text-xl font-semibold">This page didn’t load</h1>
          <p className="mt-1 text-sm text-muted">
            {!isMissingFile(error)
              ? 'Reload to try again.'
              : navigator.onLine
                ? 'The site may be busy, or was updated a moment ago. Wait a minute, then reload.'
                : 'You are offline. Check your connection, then reload.'}{' '}
            If it keeps happening, send this line to the team:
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
