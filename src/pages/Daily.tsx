import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowUpRight, Check, ChevronDown } from 'lucide-react'
import { Button, buttonClass } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState, PageHeader, SectionTitle } from '@/components/ui/Page'
import { useApp } from '@/context/AppContext'
import { KIND_LABEL, type DailyItem, type Mcq } from '@/data/daily'
import { ROLE_MAP, type RoleId } from '@/data/roles'
import { cn } from '@/lib/cn'
import { dailyFor, msUntilTomorrow, solveKey } from '@/lib/daily'
import { relatedPractice } from '@/lib/relatedPractice'

function useCountdown() {
  const [left, setLeft] = useState(() => msUntilTomorrow())
  useEffect(() => {
    const id = setInterval(() => setLeft(msUntilTomorrow()), 30_000)
    return () => clearInterval(id)
  }, [])
  const hours = Math.floor(left / 3_600_000)
  const minutes = Math.floor((left % 3_600_000) / 60_000)
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`
}

function McqRow({ mcq, index, onAnswered }: { mcq: Mcq; index: number; onAnswered: () => void }) {
  const [picked, setPicked] = useState<number | null>(null)
  const answered = picked !== null

  return (
    <li className="py-5 first:pt-0">
      <p className="text-sm font-medium">
        {index + 1}. {mcq.q}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {mcq.options.map((option, i) => {
          const isRight = i === mcq.answer
          return (
            <button
              key={i}
              type="button"
              disabled={answered}
              onClick={() => {
                setPicked(i)
                onAnswered()
              }}
              className={cn(
                'flex gap-2.5 rounded-lg border px-3 py-2 text-left text-sm transition-colors duration-150',
                !answered && 'border-line hover:bg-surface-2',
                answered && isRight && 'border-accent bg-accent-soft font-medium text-accent',
                answered && !isRight && picked === i && 'border-danger bg-danger/8 text-danger',
                answered && !isRight && picked !== i && 'border-line text-muted',
              )}
            >
              <span aria-hidden>{String.fromCharCode(65 + i)}</span>
              {option}
            </button>
          )
        })}
      </div>
      {answered && (
        <p role="status" className="anim-in mt-3 text-sm text-muted">
          <span className={cn('font-medium', picked === mcq.answer ? 'text-accent' : 'text-danger')}>
            {picked === mcq.answer ? 'Correct. ' : 'Not quite. '}
          </span>
          {mcq.why}
        </p>
      )}
    </li>
  )
}

function Challenge({ role, item }: { role: RoleId; item: DailyItem }) {
  const { solvedDaily, markDailySolved } = useApp()
  const key = solveKey(role)
  const solved = solvedDaily.includes(key)
  const related = useMemo(() => relatedPractice(role), [role])

  const [showHint, setShowHint] = useState(false)
  const [showApproach, setShowApproach] = useState(false)
  const [answeredCount, setAnsweredCount] = useState(0)

  const total = item.questions?.length ?? 0
  const allAnswered = total > 0 && answeredCount >= total

  const [unsaved, setUnsaved] = useState(false)

  useEffect(() => {
    if (!allAnswered || solved) return
    markDailySolved(key)
    // It doesn't say whether it saved, so offer another try if this is still not solved in a moment.
    const t = setTimeout(() => setUnsaved(true), 3000)
    return () => clearTimeout(t)
  }, [allAnswered, solved, markDailySolved, key])

  return (
    <div className="space-y-8">
      <Card>
        <div className="p-6">
          <h2 className="text-base font-semibold">{item.title}</h2>
          <p className="mt-0.5 text-xs text-muted">
            {KIND_LABEL[item.kind]} · {item.difficulty}
          </p>
          <p className="mt-4 max-w-prose text-sm leading-relaxed">{item.prompt}</p>

          {item.questions && (
            <ol className="mt-5 divide-y divide-line border-t border-line pt-5">
              {item.questions.map((mcq, i) => (
                <McqRow key={i} mcq={mcq} index={i} onAnswered={() => setAnsweredCount((n) => n + 1)} />
              ))}
            </ol>
          )}

          {item.hint && !item.questions && showHint && (
            <p className="anim-in mt-4 max-w-prose rounded-lg bg-surface-2 px-3.5 py-3 text-sm">
              <span className="font-medium">Hint: </span>
              {item.hint}
            </p>
          )}

          <div className="mt-6 flex items-center gap-3">
            {item.questions ? (
              <>
                <p className="text-xs text-muted">
                  {solved ? 'Done. Counted toward today.' : `${answeredCount} of ${total} answered`}
                </p>
                {unsaved && !solved && (
                  <Button size="sm" onClick={() => markDailySolved(key)}>
                    Save again
                  </Button>
                )}
              </>
            ) : solved ? (
              <p className="flex h-9 items-center gap-1.5 text-sm font-medium text-accent">
                <Check className="size-4" /> Done. Counted toward today.
              </p>
            ) : (
              <Button variant="primary" onClick={() => markDailySolved(key)}>
                Mark as done
              </Button>
            )}
            {item.hint && !item.questions && !showHint && (
              <Button variant="ghost" onClick={() => setShowHint(true)}>
                Show a hint
              </Button>
            )}
          </div>
        </div>

        {item.approach && (
          <div className="border-t border-line">
            <button
              type="button"
              onClick={() => setShowApproach((v) => !v)}
              aria-expanded={showApproach}
              className="flex w-full items-center justify-between gap-3 rounded-b-2xl px-6 py-3.5 text-left text-sm font-medium transition-colors duration-150 hover:bg-surface-2"
            >
              What a strong answer covers
              <ChevronDown
                className={cn('size-4 shrink-0 text-muted transition-transform duration-150', showApproach && 'rotate-180')}
              />
            </button>
            {showApproach && (
              <ul className="anim-in list-disc space-y-2 px-6 pb-6 pl-10 text-sm leading-relaxed marker:text-muted">
                {item.approach.map((line, i) => (
                  <li key={i} className="max-w-prose">
                    {line}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Card>

      {related.length > 0 && (
        <section>
          <SectionTitle>More like this</SectionTitle>
          <Card className="divide-y divide-line overflow-hidden">
            {related.map((q) => (
              <a
                key={q.id}
                href={q.url}
                target="_blank"
                rel="noreferrer"
                className="flex h-11 items-center gap-3 px-4 text-sm transition-colors duration-150 hover:bg-surface-2"
              >
                <span className="min-w-0 flex-1 truncate">{q.title}</span>
                <span className="shrink-0 text-xs text-muted">{q.source}</span>
                <ArrowUpRight className="size-3.5 shrink-0 text-muted" aria-label="Opens in a new tab" />
              </a>
            ))}
          </Card>
        </section>
      )}
    </div>
  )
}

export default function Daily() {
  const { profile, solvedDaily } = useApp()
  const [params, setParams] = useSearchParams()
  const resetsIn = useCountdown()

  const items = profile.targetRoles.flatMap((role) => {
    const item = dailyFor(role)
    return item ? [{ role, item, solved: solvedDaily.includes(solveKey(role)) }] : []
  })

  if (!items.length) {
    return (
      <>
        <PageHeader title="Today's challenge" />
        <EmptyState
          title="Choose your roles first"
          sub="You get one question a day for each role you are preparing for."
          action={
            <Link to="/" className={buttonClass('primary')}>
              Choose roles
            </Link>
          }
        />
      </>
    )
  }

  const current = items.find((x) => x.role === params.get('role')) ?? items[0]

  return (
    <>
      <PageHeader
        title="Today's challenge"
        sub={`Everyone preparing for a role gets the same question. New ones in ${resetsIn}.`}
        actions={
          <Link to="/forum" className={buttonClass('secondary')}>
            Discuss in the forum
          </Link>
        }
      />
      <div className={cn('grid items-start gap-8', items.length > 1 && 'grid-cols-[15rem_1fr]')}>
        {items.length > 1 && (
          <nav aria-label="Roles" className="space-y-0.5">
            {items.map(({ role, item, solved }) => (
              <button
                key={role}
                type="button"
                aria-current={role === current.role}
                onClick={() => setParams({ role }, { replace: true })}
                className={cn(
                  'flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors duration-150',
                  role === current.role ? 'bg-surface-2' : 'hover:bg-surface-2',
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{ROLE_MAP[role].label}</span>
                  <span className="block truncate text-xs text-muted">{item.title}</span>
                </span>
                {solved && <Check className="mt-0.5 size-4 shrink-0 text-accent" aria-label="Done" />}
              </button>
            ))}
          </nav>
        )}
        {/* The day is in the key, so a page left open overnight starts the new challenge afresh. */}
        <Challenge key={solveKey(current.role)} role={current.role} item={current.item} />
      </div>
    </>
  )
}
