import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Check } from 'lucide-react'
import { useDrafts, type Drafts } from '@/components/exam/useDrafts'
import { useAnswerCheck } from '@/components/feedback/useAnswerCheck'
import { NoRole } from '@/components/study/NoRole'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Textarea } from '@/components/ui/Field'
import { BackLink, PageHeader, SectionTitle } from '@/components/ui/Page'
import { useApp } from '@/context/AppContext'
import { useRole } from '@/context/useRole'
import { KIND_LABEL, type DailyItem, type Mcq } from '@/data/daily'
import { ROLE_MAP, type Role, type RoleId } from '@/data/roles'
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
    <li className="py-6 first:pt-0">
      <p className="text-base font-medium">
        {index + 1}. {mcq.q}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2 max-sm:grid-cols-1">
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
                'flex gap-2.5 rounded-xl border px-4 py-2.5 text-left text-sm transition-colors duration-150',
                !answered && 'border-line hover:border-control hover:bg-surface-2',
                answered && isRight && 'border-correct bg-correct-soft font-medium text-correct',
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
          <span className={cn('font-medium', picked === mcq.answer ? 'text-correct' : 'text-danger')}>
            {picked === mcq.answer ? 'Correct. ' : 'Not quite. '}
          </span>
          {mcq.why}
        </p>
      )}
    </li>
  )
}

/** An answer that Claude can check, like those in Practice. `children` are the buttons that come after it. */
function CheckedAnswer({
  children,
  ...answer
}: Omit<Parameters<typeof useAnswerCheck>[0], 'children'> & { children: (checkIsNext: boolean) => ReactNode }) {
  const { checkIsNext, answerBox, feedback } = useAnswerCheck({
    ...answer,
    'aria-label': 'Your answer',
  })
  return (
    <>
      <div className="mt-5 max-w-[65ch]">{answerBox}</div>
      {feedback && <div className="mt-8">{feedback}</div>}
      {children(checkIsNext)}
    </>
  )
}

const draftId = (key: string) => `daily.${key}`

/** `solvedAs` is the role and the day that the question is for. */
function Challenge({ role, item, solvedAs: key, drafts }: { role: RoleId; item: DailyItem; solvedAs: string; drafts: Drafts }) {
  const { solvedDaily, markDailySolved } = useApp()
  const solved = solvedDaily.includes(key)
  const related = useMemo(() => relatedPractice(role), [role])

  const draft = draftId(key)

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

  const actions = (checkIsNext: boolean) => (
    <div className="mt-6 flex min-h-10 flex-wrap items-center gap-2">
      {solved ? (
        <p className="mr-1 flex items-center gap-1.5 text-sm font-medium text-correct">
          <Check className="size-4" /> Done. Counted toward today.
        </p>
      ) : item.questions ? (
        <>
          <p className="text-sm text-muted">
            {answeredCount} of {total} answered
          </p>
          {unsaved && (
            <Button size="sm" onClick={() => markDailySolved(key)}>
              Save again
            </Button>
          )}
        </>
      ) : null}
      {item.approach && (
        <Button
          variant={solved || showApproach || item.questions || checkIsNext ? 'secondary' : 'primary'}
          aria-expanded={showApproach}
          onClick={() => setShowApproach(!showApproach)}
        >
          {showApproach ? 'Hide the answer' : 'Show a strong answer'}
        </Button>
      )}
      {!solved && !item.questions && (
        <Button variant={checkIsNext || (item.approach && !showApproach) ? 'secondary' : 'primary'} onClick={() => markDailySolved(key)}>
          Mark as done
        </Button>
      )}
      {item.hint && !item.questions && (
        <Button variant="ghost" aria-expanded={showHint} onClick={() => setShowHint(!showHint)}>
          {showHint ? 'Hide the hint' : 'Show a hint'}
        </Button>
      )}
    </div>
  )

  return (
    <div className="grid items-start gap-x-14 max-lg:grid-cols-1 max-lg:gap-y-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <Card className="p-8 max-sm:p-5">
        <p className="text-xs text-muted">
          {KIND_LABEL[item.kind]} for {ROLE_MAP[role].label}, {item.difficulty.toLowerCase()}
        </p>
        <h2 className="mt-1.5 text-xl font-semibold">{item.title}</h2>
        <p className="mt-3 max-w-[65ch] text-base leading-relaxed">{item.prompt}</p>

        {item.questions && (
          <ol className="mt-6 divide-y divide-line-soft border-t border-line pt-6">
            {item.questions.map((mcq, i) => (
              <McqRow key={i} mcq={mcq} index={i} onAnswered={() => setAnsweredCount((n) => n + 1)} />
            ))}
          </ol>
        )}

        {item.kind === 'guesstimate' || item.kind === 'case' ? (
          <CheckedAnswer
            caseId={item.id}
            savedAs={draft}
            answer={drafts.read(draft) ?? ''}
            onChange={(e) => drafts.write(draft, e.target.value)}
            solutionOpen={showApproach}
            placeholder={
              item.kind === 'case'
                ? 'How you would split the problem, what you would look at first and why, then your conclusion.'
                : 'How you would split the problem, what you assume, then the sums.'
            }
          >
            {actions}
          </CheckedAnswer>
        ) : (
          <>
            {!item.questions && (
              <Textarea
                aria-label="Your answer"
                rows={6}
                placeholder="Write your answer. It stays in this browser, and nobody marks it."
                className="mt-5 max-w-[65ch]"
                value={drafts.read(draft) ?? ''}
                onChange={(e) => drafts.write(draft, e.target.value)}
              />
            )}
            {actions(false)}
          </>
        )}

        {showHint && (
          <p className="anim-in mt-5 max-w-[65ch] rounded-xl bg-surface-2 px-4 py-3 text-sm">
            <span className="font-medium">Hint: </span>
            {item.hint}
          </p>
        )}
        {showApproach && (
          <section className="anim-in mt-6 border-t border-line pt-5">
            <h3 className="text-sm font-semibold">What a strong answer covers</h3>
            <ul className="mt-2 max-w-[65ch] list-disc space-y-2 pl-4 text-sm marker:text-muted">
              {item.approach!.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </section>
        )}
      </Card>

      {related.length > 0 && (
        <section>
          <SectionTitle
            right={
              <Link to={`/questions?role=${role}`} className="link tap text-xs">
                Question bank
              </Link>
            }
          >
            More for today
          </SectionTitle>
          <ul className="divide-y divide-line-soft border-t border-line">
            {related.map((q) => (
              <li key={q.id} className="py-3">
                <a href={q.url} target="_blank" rel="noreferrer" className="tap block wrap-anywhere text-sm font-medium hover:underline">
                  {q.title}
                  <ArrowUpRight className="ml-1 inline size-3.5 text-muted" aria-label="Opens in a new tab" />
                </a>
                <p className="mt-0.5 text-xs text-muted">{q.source}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function Question({ role }: { role: Role }) {
  const resetsIn = useCountdown()
  const drafts = useDrafts(useApp().profile.rollNo)
  const today = { key: solveKey(role.id), item: dailyFor(role.id)! }
  const [opened, setOpened] = useState(today)
  const isOver = opened.key !== today.key
  // A page left open overnight goes on to the new question, unless that would take away an answer.
  if (isOver && !drafts.read(draftId(opened.key))?.trim()) setOpened(today)

  return (
    <>
      <BackLink to="/">Home</BackLink>
      <PageHeader
        title={isOver ? 'Earlier question' : 'Today’s question'}
        sub={
          isOver
            ? 'A new question has come. This one stays until you open it, so you can finish your answer.'
            : `Everyone preparing for ${role.label} gets the same one. The next comes in ${resetsIn}.`
        }
        actions={isOver && <Button onClick={() => setOpened(today)}>Open today’s question</Button>}
      />
      <Challenge key={opened.key} solvedAs={opened.key} role={role.id} item={opened.item} drafts={drafts} />
    </>
  )
}

export default function Daily() {
  const { role } = useRole()
  if (!role || !dailyFor(role.id)) return <NoRole title="Today’s question" />
  return <Question key={role.id} role={role} />
}
