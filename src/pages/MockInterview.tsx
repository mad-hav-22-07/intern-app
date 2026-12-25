import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { LeaveGuard } from '@/components/exam/LeaveGuard'
import { TimeLeft } from '@/components/exam/TimeLeft'
import { useTimeLeft } from '@/components/exam/useTimeLeft'
import { ProjectQuestionList } from '@/components/interview/ProjectQuestionList'
import { NoRole } from '@/components/study/NoRole'
import { AdviceList } from '@/components/ui/AdviceList'
import { Button, buttonClass } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Field'
import { BackLink, PageHeader, SectionTitle } from '@/components/ui/Page'
import { Tabs } from '@/components/ui/Tabs'
import { useApp } from '@/context/AppContext'
import { useRole } from '@/context/useRole'
import { INTERVIEW_ADVICE } from '@/data/advice'
import { ROUNDS, type Round } from '@/data/interviews'
import type { ProjectQuestion } from '@/data/projectQuestions'
import type { Role, RoleId } from '@/data/roles'
import { drawProjectRound, PROJECT_ROUND, slotsFor, swapQuestion, type ProjectRound } from '@/lib/projectRound'
import { clock } from '@/lib/time'
import { useUnsaved } from '@/lib/unsaved'

type Answer = { question: string; answer: string }

/** Follow-ups count as questions of their own. `at` is the place in the script. */
const questionsOf = (round: Round) =>
  round.script.flatMap(({ q, followUp, listeningFor }, at) => [
    { text: q, listeningFor, at },
    ...(followUp ? [{ text: followUp, listeningFor: undefined, at }] : []),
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
        <div key={q} className="grid grid-cols-[minmax(0,1fr)_20rem] gap-x-14 py-6 text-sm">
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

type SessionProps = {
  round: Round
  /** Only the project round has this. It replaces the question at that place in the script. */
  onSwap?: (at: number) => void
}

function Session({ round, onSwap }: SessionProps) {
  const { logActivity } = useApp()
  const questions = questionsOf(round)
  const [answers, setAnswers] = useState<Answer[]>([])
  const [draft, setDraft] = useState('')
  const [copied, setCopied] = useState(false)
  const [showing, setShowing] = useState(false)
  const current = questions[answers.length]
  const finished = current === undefined
  const seconds = useTimeLeft(round.minutes, !finished)
  useUnsaved(finished && !copied)
  const started = answers.length > 0 || draft.trim() !== ''
  const back = <BackLink to="/mock-interview">Mock interviews</BackLink>

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!draft.trim()) return
    if (answers.length === questions.length - 1) logActivity('mock-interview')
    setAnswers((prev) => [...prev, { question: current.text, answer: draft.trim() }])
    setDraft('')
    setShowing(false)
  }

  async function copy() {
    await navigator.clipboard.writeText(answers.map((a) => `${a.question}\n${a.answer}`).join('\n\n'))
    setCopied(true)
  }

  if (finished) {
    return (
      <>
        {back}
        <PageHeader
          title="Round finished"
          sub={`${round.label}, ${clock(round.minutes * 60 - seconds)} used. ${
            onSwap
              ? 'Nobody marks this. Compare your answers with the notes beside them.'
              : 'Read your answers back and ask a friend what they would push on.'
          }`}
        />
        <div className="mb-8 flex items-center gap-4">
          <Button variant="primary" onClick={copy} className="w-36">
            {copied ? 'Copied' : 'Copy answers'}
          </Button>
          <Link to="/mock-interview" className={buttonClass()}>
            Choose another round
          </Link>
          <p className="text-sm text-muted">Answers aren’t saved. Copy them if you want to keep them.</p>
        </div>
        {onSwap ? (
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
      {started && <LeaveGuard title="Leave this interview?" sub="Your answers will be lost." />}
      {back}
      <PageHeader
        title={round.label}
        sub={`Question ${answers.length + 1} of ${questions.length}`}
        actions={<TimeLeft seconds={seconds} />}
      />

      <form onSubmit={submit} className="max-w-3xl">
        <h2 id="question" className="text-xl font-semibold text-pretty">
          {current.text}
        </h2>
        <Textarea
          key={current.text}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit(e)
          }}
          rows={9}
          autoFocus
          aria-labelledby="question"
          placeholder="Answer the way you would say it out loud."
          className="mt-4"
        />
        <div className="mt-3 flex items-center gap-3">
          <Button type="submit" variant="primary" disabled={!draft.trim()}>
            {answers.length === questions.length - 1 ? 'Finish round' : 'Next question'}
          </Button>
          <p className="text-xs text-muted">Ctrl or Cmd with Enter also works.</p>
          {onSwap && current.listeningFor && (
            <div className="ml-auto flex gap-1">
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
        {showing && <p className="anim-in mt-4 rounded-xl bg-surface-2 px-4 py-3 text-sm">{current.listeningFor}</p>}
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
function ProjectSession({ role: current, asked, onAsk }: { role: RoleId; asked: ProjectQuestion[]; onAsk: (script: ProjectQuestion[]) => void }) {
  const [role] = useState(current)
  const [round, setRound] = useState<ProjectRound>(() => drawProjectRound(role, asked))
  useEffect(() => onAsk(round.script), [round, onAsk])
  return <Session round={round} onSwap={(at) => setRound(swapQuestion(round, role, at, asked))} />
}

export default function MockInterview() {
  const { role } = useRole()
  const [params, setParams] = useSearchParams()
  /** Every project question shown since the page opened, so the next round asks others. */
  const [asked, setAsked] = useState<ProjectQuestion[]>([])
  const onAsk = useCallback((script: ProjectQuestion[]) => setAsked((prev) => [...prev, ...script]), [])

  if (!role) return <NoRole title="Mock interviews" />
  const id = params.get('round')
  if (id === PROJECT_ROUND.id) return <ProjectSession role={role.id} asked={asked} onAsk={onAsk} />
  const round = Object.values(ROUNDS).flat().find((r) => r.id === id)
  if (round) return <Session key={round.id} round={round} />

  const showsQuestions = params.get('tab') === 'questions'
  return (
    <>
      <PageHeader
        title="Mock interviews"
        sub={`Practise answering ${role.label} questions against the clock. Nobody marks your answers.`}
      />
      <div className="mb-8">
        <Tabs
          label="What to look at"
          value={showsQuestions ? 'questions' : 'rounds'}
          onChange={(tab) => setParams(tab === 'questions' ? { tab } : {}, { replace: true })}
          items={[
            { value: 'rounds', label: 'Rounds' },
            { value: 'questions', label: 'Project questions' },
          ]}
        />
      </div>
      {showsQuestions ? <ProjectQuestionList role={role} kind={params.get('kind')} /> : <Rounds role={role} />}
    </>
  )
}

function Rounds({ role }: { role: Role }) {
  const rounds = [
    // Each of its questions has a follow-up.
    { ...PROJECT_ROUND, count: 2 * slotsFor(role.id).length },
    ...ROUNDS[role.id].map((round) => ({ ...round, count: questionsOf(round).length })),
  ]
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_20rem] items-start gap-x-14">
      <section>
        <SectionTitle>Rounds for {role.label}</SectionTitle>
        <ul className="divide-y divide-line-soft border-t border-line">
          {rounds.map(({ id, label, desc, count, minutes }) => (
            <li key={id} className="flex items-center gap-8 py-5">
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold">{label}</h3>
                <p className="mt-0.5 max-w-[65ch] text-pretty text-sm">{desc}</p>
                <p className="mt-1 text-xs tabular-nums text-muted">
                  {count} questions · {minutes} min
                </p>
              </div>
              <Link to={`?round=${id}`} aria-label={`Start ${label}`} className={buttonClass()}>
                Start
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <SectionTitle>Before an interview</SectionTitle>
        <div className="border-t border-line pt-3.5">
          <AdviceList items={INTERVIEW_ADVICE.filter((a) => !a.roles || a.roles.includes(role.id))} />
        </div>
      </section>
    </div>
  )
}
