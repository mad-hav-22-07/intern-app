import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { useWhyWaiting, WAITING } from '@/lib/waiting'

/**
 * Shown over a page while something on it is being sent again. It never takes a tap from what is under it. A dialog
 * says the same inside, where this can't be read.
 */
export function WaitingNote() {
  const why = useWhyWaiting()
  const note = why && WAITING[why]
  // In <body>, because a coding round switches off everything in the page behind it.
  return createPortal(
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center px-(--edge) in-[body:has([aria-modal])]:hidden max-lg:bottom-[calc(5rem+var(--safe-bottom)+var(--keyboard))]"
    >
      {note && (
        <div className="anim-in max-w-md rounded-xl border border-line bg-surface px-4 py-3 shadow-float">
          <p className="text-sm font-medium">{note.title}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">{note.text}</p>
        </div>
      )}
    </div>,
    document.body,
  )
}

/** Shown while a signed-in student's data loads. Says nothing at first, since that is usually quick. */
export function AccountLoading() {
  const why = useWhyWaiting()
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <div className="grid min-h-dvh place-items-center p-6" role="status">
      {seconds > 0 && (
        <div className="anim-fade max-w-sm text-center">
          <p className="text-sm font-medium">Loading your account</p>
          {(why || seconds > 4) && (
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {why === 'busy'
                ? WAITING.busy.text
                : 'If nobody has used the site for a while, the database has to start up first. That can take 30 seconds.'}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export function AccountFailed({
  message,
  onRetry,
  onSignOut,
}: {
  message: string
  onRetry: () => void
  onSignOut: () => void
}) {
  return (
    <div className="grid min-h-dvh place-items-center p-6">
      <div className="anim-in max-w-sm text-center" role="alert">
        <h1 className="text-lg font-semibold tracking-tight">Your account didn’t load</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">{message}</p>
        <div className="mt-5 flex justify-center gap-2">
          <Button variant="ghost" onClick={onSignOut}>
            Log out
          </Button>
          <Button variant="primary" onClick={onRetry}>
            Try again
          </Button>
        </div>
      </div>
    </div>
  )
}

export function SaveFailed({ message, onClose }: { message: string; onClose: () => void }) {
  return createPortal(
    <div
      role="alert"
      className="anim-in fixed bottom-6 left-1/2 z-50 flex w-full max-w-md -translate-x-1/2 max-lg:bottom-[calc(1rem+var(--safe-bottom)+var(--keyboard))] max-sm:max-w-[calc(100vw-1.5rem)] items-start gap-4 rounded-xl border border-danger/30 bg-surface px-4 py-3 shadow-float"
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-danger">A change wasn’t saved, so it was undone</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">{message}</p>
      </div>
      <Button size="sm" variant="ghost" onClick={onClose}>
        Dismiss
      </Button>
    </div>,
    document.body,
  )
}
