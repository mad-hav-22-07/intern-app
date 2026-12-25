import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Check, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { WaitingCount } from '@/components/friends/WaitingCount'
import { buttonClass } from '@/components/ui/Button'
import { useChallenges } from '@/context/ChallengesContext'
import { cn } from '@/lib/cn'

type Origin = { source: string; title: string; url: string }

const onDark =
  'rounded-lg text-nav-muted outline-nav-accent transition-colors duration-150 hover:bg-nav-2 hover:text-nav-ink'

function StepLink({ to, label, children }: { to?: string; label: string; children: ReactNode }) {
  if (!to) return <span className="grid size-8 place-items-center text-nav-line">{children}</span>
  return (
    <Link to={to} aria-label={label} title={label} className={cn(onDark, 'grid size-8 place-items-center')}>
      {children}
    </Link>
  )
}

/** The full-window frame around one practice problem: statement on the left, editor on the right. */
export function ProblemShell({
  title,
  listHref,
  previousHref,
  nextHref,
  origin,
  solved,
  justSolved,
  onDismiss,
  statement,
  solver,
}: {
  title: string
  listHref: string
  previousHref?: string
  nextHref?: string
  origin?: Origin
  solved: boolean
  justSolved: boolean
  onDismiss: () => void
  statement: ReactNode
  solver: ReactNode
}) {
  const { waiting } = useChallenges()
  useEffect(() => {
    document.title = `${title} · Internship Prep`
  }, [title])

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex h-12 shrink-0 items-center gap-3 bg-nav px-4 text-nav-ink">
        <Link to={listHref} className={cn(onDark, 'flex h-8 items-center gap-1.5 px-2 text-xs')}>
          <ArrowLeft className="size-4" /> Practice
        </Link>
        {solved && (
          <span className="flex shrink-0 items-center gap-1 text-xs text-nav-correct">
            <Check className="size-4" /> Solved
          </span>
        )}
        <span className="flex-1" />
        {waiting > 0 && (
          <Link to="/friends?tab=challenges" className={cn(onDark, 'flex h-8 shrink-0 items-center gap-2 px-2 text-xs')}>
            Friends <WaitingCount />
          </Link>
        )}
        {origin && (
          <a
            href={origin.url}
            target="_blank"
            rel="noreferrer"
            className="shrink-0 truncate text-xs text-nav-muted underline-offset-4 outline-nav-accent hover:text-nav-ink hover:underline"
          >
            Based on {origin.title}, {origin.source}
          </a>
        )}
        <nav aria-label="Problems" className="flex shrink-0">
          <StepLink to={previousHref} label="Previous problem">
            <ChevronLeft className="size-4" />
          </StepLink>
          <StepLink to={nextHref} label="Next problem">
            <ChevronRight className="size-4" />
          </StepLink>
        </nav>
      </header>

      <main className="grid min-h-0 flex-1 grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {statement}
        {solver}
      </main>

      {justSolved && (
        <div
          role="status"
          className="anim-in fixed bottom-6 left-6 flex items-center gap-4 rounded-2xl border border-line bg-surface py-3 pl-5 pr-3 shadow-float"
        >
          <p className="text-sm">
            <span className="font-semibold text-correct">Accepted.</span> Counted toward today.
          </p>
          {nextHref && (
            <Link to={nextHref} className={buttonClass('secondary', 'sm')}>
              Next problem
            </Link>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss"
            className="grid size-8 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
          >
            <X className="size-4" />
          </button>
        </div>
      )}
    </div>
  )
}
