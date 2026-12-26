import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Check } from 'lucide-react'
import { Link } from 'react-router-dom'
import { LeaveGuard } from '@/components/exam/LeaveGuard'
import { TimeLeft } from '@/components/exam/TimeLeft'
import { useTimeLeft } from '@/components/exam/useTimeLeft'
import { Button, buttonClass } from '@/components/ui/Button'
import { Input, Textarea } from '@/components/ui/Field'
import { BackLink, PageHeader, SectionTitle } from '@/components/ui/Page'
import { useApp } from '@/context/AppContext'
import { useAboveKeyboard } from '@/hooks/useAboveKeyboard'
import { phoneToTop, useWide } from '@/hooks/useWide'
import type { Round } from '@/data/interviews'
import type { ProjectQuestion } from '@/data/projectQuestions'
import type { RoleId } from '@/data/roles'
import { drawProjectRound, PROJECT_ROUND, swapQuestion, type ProjectRound } from '@/lib/projectRound'
import { useNoInterruptions } from '@/lib/onClock'
import { clock } from '@/lib/time'
import { useUnsaved } from '@/lib/unsaved'
import { forgetRound, keepRound, keptRound } from './keptRound'

type Answer = { question: string; answer: string }

/** Every question and follow-up, one after the other. `at` is the place in the script. */
const questionsOf = (round: Round) =>
  round.script.flatMap(({ q, followUp, listeningFor, result }, at) => [
    { text: q, listeningFor, result, at, isFollowUp: false },
    ...(followUp ? [{ text: followUp, listeningFor: undefined, result: undefined, at, isFollowUp: true }] : []),
  ])

function Answers({ answers }: { answers: Answer[] }) {
  return (
    <div className="divide-y divide-line-soft border-t border-line">
      {answers.map((a, i) => (
        <div key={i} className="py-5 text-sm">
          <p className="font-medium">{a.question}</p>
          <p className="mt-2 whitespace-pre-wrap wrap-anywhere">{a.answer}</p>
        </div>
      ))}
    </div>
  )
}

/** Each question with its follow-up, beside what a good answer contains. */
function AnswersToCompare({ script, answers }: { script: Round['script']; answers: Answer[] }) {
  return (
    <div className="divide-y divide-line-soft border-t border-line">
      {script.map(({ q, listeningFor }, i) => (
        <div key={q} className="grid gap-x-14 py-6 max-lg:grid-cols-1 max-lg:gap-y-5 lg:grid-cols-[minmax(0,1fr)_20rem] text-sm">
          <div className="min-w-0 max-w-[70ch] space-y-5">
            {answers.slice(2 * i, 2 * i + 2).map((a) => (
              <div key={a.question}>
                <p className="font-medium">{a.question}</p>
                <p className="mt-2 whitespace-pre-wrap wrap-anywhere">{a.answer}</p>
              </div>
            ))}
          </div>
          <div>
            <p className="font-medium">What a good answer contains</p>
            <p className="mt-2 text-muted">{listeningFor}</p>
          </div>
        </div>
      ))}
    </div>
  )
}

/** "₹2,961" and "2961.0" are the same number. */
const numberIn = (text: string) => Number(text.replace(/[₹,\s]/g, '') || NaN)

/** The sums, marked here. */
function Sums({ script, answers }: { script: Round['script']; answers: Answer[] }) {
  return (
    <ol className="max-w-3xl divide-y divide-line-soft border-t border-line text-sm">
      {script.map(({ q, result }, i) => {
        const isRight = numberIn(answers[i].answer) === result
        return (
          <li key={q} className="grid gap-x-8 py-4 max-lg:grid-cols-1 max-lg:gap-y-1 lg:grid-cols-[minmax(0,1fr)_10rem_12rem] tabular-nums">
            <span className="font-medium">{q}</span>
            <span className="wrap-anywhere">
              <span className="sr-only">You said </span>
              {answers[i].answer}
            </span>
            {isRight ? (
              <span className="flex items-center gap-1.5 text-correct">
                <Check className="size-4 shrink-0" /> Right
              </span>
            ) : (
              <span className="text-danger">Wrong, it’s {result?.toLocaleString('en-IN')}</span>
            )}
          </li>
        )
      })}
    </ol>
  )
}

type SessionProps = {
  round: Round
  /** Only the project round has this: the role its questions were drawn for. */
  role?: RoleId
  /** Only the project round has this. It replaces the question at that place in the script. */
  onSwap?: (at: number) => void
}

/** A round with the same questions for everyone, which nobody follows up or marks. Sums are the exception. */
export function FixedRound({ round, role, onSwap }: SessionProps) {
  const { logActivity, profile } = useApp()
  const { rollNo } = profile
  const [kept] = useState(() => keptRound(rollNo, round.id))
  const questions = questionsOf(round)
  const [answers, setAnswers] = useState<Answer[]>(kept?.answers ?? [])
  const [draft, setDraft] = useState(kept?.draft ?? '')
  const [startedAt] = useState(kept?.startedAt ?? Date.now())
  const [copied, setCopied] = useState(false)
  const [showing, setShowing] = useState(false)
  const wide = useWide()
  const form = useRef<HTMLFormElement>(null)
  const answerBox = useAboveKeyboard()
  const toCover = useRef<HTMLParagraphElement>(null)
  // On a phone it opens below the screen.
  useEffect(() => {
    if (showing && !wide) toCover.current!.scrollIntoView({ block: 'nearest' })
  }, [showing])
  const current = questions[answers.length]
  const finished = current === undefined
  const seconds = useTimeLeft(round.minutes, !finished, startedAt)
  const isUnsaved = finished && !copied
  useUnsaved(isUnsaved)
  useNoInterruptions(isUnsaved)
  const started = answers.length > 0 || draft.trim() !== ''
  useEffect(() => {
    if (finished) forgetRound(rollNo, round.id)
    else if (started) keepRound(rollNo, { role, round, startedAt, answers, draft })
  }, [finished, started, rollNo, role, round, startedAt, answers, draft])
  const back = <BackLink to="/mock-interview">Mock interviews</BackLink>

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!draft.trim()) return
    if (answers.length === questions.length - 1) logActivity('mock-interview')
    setAnswers((prev) => [...prev, { question: current.text, answer: draft.trim() }])
    setDraft('')
    setShowing(false)
    if (answers.length === questions.length - 1) phoneToTop()
    // On a phone the next question would be above the screen.
    else if (!wide) form.current!.scrollIntoView()
  }

  async function copy() {
    await navigator.clipboard.writeText(answers.map((a) => `${a.question}\n${a.answer}`).join('\n\n'))
    setCopied(true)
  }

  const isSums = round.script.every(({ result }) => result !== undefined)

  if (finished) {
    const right = round.script.filter(({ result }, i) => isSums && numberIn(answers[i].answer) === result).length
    return (
      <>
        {back}
        <PageHeader
          title="Round finished"
          sub={`${round.label}, ${clock(round.minutes * 60 - seconds)} used. ${
            isSums
              ? `${right} of ${round.script.length} right.`
              : onSwap
                ? `Nobody marks this. Compare your answers with the notes ${wide ? 'beside' : 'below'} them.`
                : 'Nobody marks this. Read your answers back and ask a friend what they would push on.'
          }`}
        />
        <div className="mb-8 flex items-center gap-4 max-sm:flex-wrap max-sm:gap-3">
          <Button variant="primary" onClick={copy} className="w-36">
            {copied ? 'Copied' : 'Copy answers'}
          </Button>
          <Link to="/mock-interview" className={buttonClass()}>
            Choose another round
          </Link>
          <p className="text-sm text-muted">Answers aren’t saved. Copy them if you want to keep them.</p>
        </div>
        {isSums ? (
          <Sums script={round.script} answers={answers} />
        ) : onSwap ? (
          <AnswersToCompare script={round.script} answers={answers} />
        ) : (
          <div className="max-w-3xl">
            <Answers answers={answers} />
          </div>
        )}
      </>
    )
  }

  return (
    <>
      {started && <LeaveGuard title="Leave this interview?" sub="Your answers will be lost." onLeave={() => forgetRound(rollNo, round.id)} />}
      {back}
      <PageHeader
        title={round.label}
        sub={`Question ${current.at + 1} of ${round.script.length}${current.isFollowUp ? ', follow-up' : ''}`}
        actions={<TimeLeft seconds={seconds} />}
      />

      <form ref={form} onSubmit={submit} className="max-w-3xl max-lg:scroll-mt-4">
        <h2 id="question" className="text-xl font-semibold text-pretty">
          {current.text}
        </h2>
        <div ref={answerBox} className="max-lg:scroll-mb-2 low:sm:grid low:sm:grid-cols-[minmax(0,1fr)_auto] low:sm:gap-x-4">
          {isSums ? (
            <Input
              key={current.text}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              inputMode="decimal"
              autoComplete="off"
              // From the second sum on the phone's keyboard is open already, and should stay.
              autoFocus={wide || answers.length > 0}
              aria-labelledby="question"
              className="mt-4 max-w-60 tabular-nums"
            />
          ) : (
            <Textarea
              key={current.text}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit(e)
              }}
              rows={9}
              autoFocus={wide}
              aria-labelledby="question"
              placeholder="Answer the way you would say it out loud."
              className="mt-4 low:h-36"
            />
          )}
          <div className="mt-3 flex items-center gap-3 max-sm:flex-wrap low:sm:mt-4 low:sm:flex-col low:sm:items-stretch low:sm:gap-1">
            <Button type="submit" variant="primary" disabled={!draft.trim()}>
              {answers.length === questions.length - 1 ? 'Finish round' : 'Next question'}
            </Button>
            {wide && <p className="text-xs text-muted">{isSums ? 'Enter also works.' : 'Ctrl or Cmd with Enter also works.'}</p>}
            {onSwap && current.listeningFor && (
              <div className="ml-auto flex gap-1 max-sm:-mx-4 max-sm:basis-[calc(100%+2rem)] max-sm:justify-between low:sm:ml-0 low:sm:flex-col">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={!!draft.trim()}
                  onClick={() => {
                    onSwap(current.at)
                    setShowing(false)
                  }}
                >
                  Ask something else
                </Button>
                <Button type="button" variant="ghost" aria-expanded={showing} onClick={() => setShowing(!showing)}>
                  {showing ? 'Hide' : 'Show'} what to cover
                </Button>
              </div>
            )}
          </div>
        </div>
        {showing && <p ref={toCover} className="anim-in mt-4 max-lg:scroll-mb-4 rounded-xl bg-surface-2 px-4 py-3 text-sm">{current.listeningFor}</p>}
      </form>

      {answers.length > 0 && (
        <section className="mt-12 max-w-3xl">
          <SectionTitle>Earlier answers</SectionTitle>
          <Answers answers={answers} />
        </section>
      )}
    </>
  )
}

/** Drawn when it opens. It keeps the role it was drawn for, because the sidebar can change the role during a round. */
export function FixedProjectRound({
  role: current,
  asked,
  onAsk,
}: {
  role: RoleId
  asked: ProjectQuestion[]
  onAsk: (script: ProjectQuestion[]) => void
}) {
  const [role] = useState(current)
  const { rollNo } = useApp().profile
  const [round, setRound] = useState(() => {
    const kept = keptRound(rollNo, PROJECT_ROUND.id)
    if (kept?.role === role) return kept.round as ProjectRound
    forgetRound(rollNo, PROJECT_ROUND.id)
    return drawProjectRound(role, asked)
  })
  useEffect(() => onAsk(round.script), [round, onAsk])
  return <FixedRound round={round} role={role} onSwap={(at) => setRound(swapQuestion(round, role, at, asked))} />
}
