import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Check, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { WaitingCount } from '@/components/friends/WaitingCount'
import { buttonClass } from '@/components/ui/Button'
import { Tabs } from '@/components/ui/Tabs'
import { useChallenges } from '@/context/ChallengesContext'
import { useWide } from '@/hooks/useWide'
import { cn } from '@/lib/cn'
import { keepFocus } from '@/lib/keepFocus'
import { PhoneMenu } from './Nav'

type Origin = { source: string; title: string; url: string }

const onDark =
  'rounded-lg text-nav-muted outline-nav-accent transition-colors duration-150 hover:bg-nav-2 hover:text-nav-ink'

function StepLink({ to, label, children }: { to?: string; label: string; children: ReactNode }) {
  if (!to) return <span className="grid size-8 place-items-center text-nav-line max-lg:size-11">{children}</span>
  return (
    <Link to={to} aria-label={label} title={label} className={cn(onDark, 'grid size-8 place-items-center max-lg:size-11')}>
      {children}
    </Link>
  )
}

/**
 * The full-window frame around one practice problem: statement on the left, editor on the right. On a phone, one of
 * them at a time, and in a low window the page scrolls, since the two bars would leave no room to type.
 */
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
  const { waiting, friendRequests } = useChallenges()
  const wide = useWide()
  const [side, setSide] = useState<'problem' | 'code'>('problem')
  useEffect(() => {
    document.title = `${title} · Internship Prep`
    // The link that led here has gone, and the keyboard's place with it.
    if (document.activeElement === document.body) keepFocus()
  }, [title])

  const basedOn = origin && <>Based on {origin.title}, {origin.source}</>

  return (
    <div className="flex h-dvh flex-col max-lg:h-[calc(100dvh-var(--keyboard))] low:h-auto low:min-h-dvh">
      <header
        data-bar
        className="flex h-12 shrink-0 items-center gap-3 bg-nav px-4 text-nav-ink max-lg:h-(--bar) max-lg:gap-1 max-lg:px-[calc(var(--edge)-0.625rem)] max-lg:pt-[env(safe-area-inset-top)]"
      >
        {!wide && <PhoneMenu key={title} />}
        <Link to={listHref} className={cn(onDark, 'flex h-8 items-center gap-1.5 px-2 text-xs max-lg:h-11')}>
          <ArrowLeft className="size-4" /> Practice
        </Link>
        {solved && (
          <span className="flex shrink-0 items-center gap-1 text-xs text-nav-correct">
            <Check className={cn('size-4', justSolved && 'anim-draw')} /> Solved
          </span>
        )}
        <span className="flex-1" />
        {wide && (waiting > 0 || friendRequests > 0) && (
          <Link to={waiting ? '/friends?tab=challenges' : '/friends'} className={cn(onDark, 'flex h-8 shrink-0 items-center gap-2 px-2 text-xs')}>
            Friends <WaitingCount />
          </Link>
        )}
        {wide && origin && (
          <a
            href={origin.url}
            target="_blank"
            rel="noreferrer"
            className="shrink-0 truncate text-xs text-nav-muted underline-offset-4 outline-nav-accent hover:text-nav-ink hover:underline"
          >
            {basedOn}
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

      <main id="content" tabIndex={-1} className="grid outline-none min-h-0 flex-1 max-lg:grid-cols-1 max-lg:grid-rows-[auto_minmax(0,1fr)] low:block low:flex-none lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {!wide && (
          <div className="flex items-center gap-4 border-b border-line px-(--edge) py-1.5">
            <Tabs
              label="Problem or code"
              value={side}
              onChange={setSide}
              items={[
                { value: 'problem', label: 'Problem' },
                { value: 'code', label: 'Your code' },
              ]}
            />
            {origin && (
              <a href={origin.url} target="_blank" rel="noreferrer" className="flex min-h-11 min-w-0 flex-1 items-center text-xs text-muted">
                <span className="line-clamp-2">{basedOn}</span>
              </a>
            )}
          </div>
        )}
        {/* Both stay on the page, so that nothing typed or run is lost. */}
        <div className={!wide && side !== 'problem' ? 'hidden' : 'contents'}>{statement}</div>
        <div className={!wide && side !== 'code' ? 'hidden' : 'contents'}>{solver}</div>
      </main>

      {justSolved && (
        <div
          role="status"
          className="anim-in fixed bottom-6 left-6 flex items-center gap-4 rounded-2xl border border-line bg-surface py-3 pl-5 pr-3 shadow-float max-lg:static max-lg:m-3 max-lg:mb-[calc(0.75rem+var(--safe-bottom))] max-lg:gap-2"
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
            onClick={() => {
              keepFocus()
              onDismiss()
            }}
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
