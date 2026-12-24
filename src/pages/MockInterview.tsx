import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { LeaveDialog, LeaveGuard } from '@/components/exam/LeaveGuard'
import { useTimeLeft } from '@/components/exam/useTimeLeft'
import { ProjectQuestionList } from '@/components/interview/ProjectQuestionList'
import { AdviceList } from '@/components/ui/AdviceList'
import { Button, buttonClass } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Textarea } from '@/components/ui/Field'
import { EmptyState, PageHeader, SectionTitle } from '@/components/ui/Page'
import { Tabs } from '@/components/ui/Tabs'
import { useApp } from '@/context/AppContext'
import { useRole } from '@/context/useRole'
import { INTERVIEW_ADVICE } from '@/data/advice'
import { ROUNDS, type Round } from '@/data/interviews'
import type { ProjectQuestion } from '@/data/projectQuestions'
import { ROLE_MAP, type RoleId } from '@/data/roles'
import { drawProjectRound, PROJECT_ROUND, slotsFor, swapQuestion, type ProjectRound } from '@/lib/projectRound'
import { clock } from '@/lib/time'

type Answer = { question: string; answer: string }

/** Follow-ups count as questions of their own. `at` is the place in the script. */
const questionsOf = (round: Round) =>
  round.script.flatMap(({ q, followUp, listeningFor }, at) => [
    { text: q, listeningFor, at },
    ...(followUp ? [{ text: followUp, listeningFor: undefined, at }] : []),
  ])

function Answers({ answers }: { answers: Answer[] }) {
  return (
    <Card className="divide-y divide-line">
      {answers.map((a, i) => (
        <div key={i} className="p-5 text-sm">
          <p className="font-medium">{a.question}</p>
          <p className="mt-2 whitespace-pre-wrap text-muted">{a.answer}</p>
        </div>
      ))}
    </Card>
  )
}

/** Each question with its follow-up, beside what a good answer contains. */
function AnswersToCompare({ script, answers }: { script: Round['script']; answers: Answer[] }) {
  return (
    <Card className="divide-y divide-line">
      {script.map(({ q, listeningFor }, i) => (
        <div key={q} className="grid grid-cols-[1fr_18rem] gap-8 p-5 text-sm">
          <div className="min-w-0 space-y-4">
            {answers.slice(2 * i, 2 * i + 2).map((a) => (
              <div key={a.question}>
                <p className="font-medium">{a.question}</p>
                <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-muted">{a.answer}</p>
              </div>
            ))}
          </div>
          <div>
            <p className="font-medium">What a good answer contains</p>
            <p className="mt-2 text-muted">{listeningFor}</p>
          </div>
        </div>
      ))}
    </Card>
  )
}

type SessionProps = {
  round: Round
  onExit: () => void
  /** Only the project round has this. It replaces the question at that place in the script. */
  onSwap?: (at: number) => void
}

function Session({ round, onExit, onSwap }: SessionProps) {
  const { logActivity } = useApp()
  const questions = questionsOf(round)
  const [answers, setAnswers] = useState<Answer[]>([])
  const [draft, setDraft] = useState('')
  const [copied, setCopied] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [showing, setShowing] = useState(false)
  const current = questions[answers.length]
  const finished = current === undefined
  const seconds = useTimeLeft(round.minutes, !finished)
  const started = answers.length > 0 || draft.trim() !== ''
  const warning = { title: 'Leave this interview?', sub: 'Your answers will be lost.' }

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
      <div className={onSwap ? 'max-w-5xl' : 'max-w-3xl'}>
        <PageHeader
          title="Round finished"
          sub={`${round.label}, ${clock(round.minutes * 60 - seconds)} used. ${
            onSwap
              ? 'Nobody marks this. Compare your answers with the notes beside them.'
              : 'Read your answers back and ask a friend what they would push on.'
          }`}
        />
        {onSwap ? <AnswersToCompare script={round.script} answers={answers} /> : <Answers answers={answers} />}
        <div className="mt-5 flex gap-2">
          <Button variant="primary" onClick={onExit}>
            Choose another round
          </Button>
          <Button onClick={copy} className="w-32">
            {copied ? 'Copied' : 'Copy answers'}
          </Button>
        </div>
        <p className="mt-3 text-xs text-muted">Answers are not saved. Copy them if you want to keep them.</p>
      </div>
    )
  }

  return (
    <div className="max-w-3xl">
      {started && <LeaveGuard {...warning} />}
      <LeaveDialog open={leaving} onStay={() => setLeaving(false)} onLeave={onExit} {...warning} />
      <div className="mb-6 flex items-center justify-between text-xs">
        <button type="button" onClick={() => (started ? setLeaving(true) : onExit())} className="flex items-center gap-1.5 text-muted hover:text-ink">
          <ArrowLeft className="size-3.5" /> Leave {round.label}
        </button>
        <p className="tabular-nums text-muted">
          Question {answers.length + 1} of {questions.length} ·{' '}
          <span className="font-medium text-ink">{seconds > 0 ? `${clock(seconds)} left` : 'Time is up'}</span>
        </p>
      </div>

      <form onSubmit={submit}>
        <h1 id="question" className="text-base font-semibold leading-relaxed">
          {current.text}
        </h1>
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
        {showing && <p className="mt-4 text-sm">{current.listeningFor}</p>}
      </form>

      {answers.length > 0 && (
        <section className="mt-10">
          <SectionTitle>Earlier answers</SectionTitle>
          <Answers answers={answers} />
        </section>
      )}
    </div>
  )
}

export default function MockInterview() {
  const { profile } = useApp()
  const roles = profile.targetRoles
  const { role: chosen, choose } = useRole()
  const [active, setActive] = useState<Round | null>(null)
  const [project, setProject] = useState<ProjectRound | null>(null)
  /** Every project question shown since the page opened, so the next round asks others. */
  const [asked, setAsked] = useState<ProjectQuestion[]>([])

  if (!roles.length) {
    return (
      <>
        <PageHeader title="Mock interview" />
        <EmptyState
          title="Choose your roles first"
          sub="Each role has its own interview rounds."
          action={
            <Link to="/" className={buttonClass('primary')}>
              Choose roles
            </Link>
          }
        />
      </>
    )
  }

  if (active) return <Session round={active} onExit={() => setActive(null)} />

  const role = roles.find((r) => r === chosen?.id) ?? roles[0]

  function open(next: ProjectRound) {
    setProject(next)
    setAsked((prev) => [...prev, ...next.script])
  }
  if (project) {
    return (
      <Session
        round={project}
        onExit={() => setProject(null)}
        onSwap={(at) => open(swapQuestion(project, role, at, asked))}
      />
    )
  }

  const rows = [
    // Each of its questions has a follow-up.
    { ...PROJECT_ROUND, count: 2 * slotsFor(role).length, start: () => open(drawProjectRound(role, asked)) },
    ...ROUNDS[role].map((round) => ({ ...round, count: questionsOf(round).length, start: () => setActive(round) })),
  ]
  return (
    <>
      <PageHeader
        title="Mock interview"
        sub="Practise answering against the clock. Nobody marks your answers."
        actions={
          roles.length > 1 && (
            <Tabs
              label="Role"
              value={role}
              onChange={choose}
              items={roles.map((r) => ({ value: r, label: ROLE_MAP[r].label }))}
            />
          )
        }
      />
      <div className="space-y-8">
        <Card className="divide-y divide-line">
          {rows.map((round) => (
            <div key={round.id} className="flex items-center gap-6 px-5 py-4">
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-semibold">{round.label}</h2>
                <p className="mt-0.5 text-sm text-muted">{round.desc}</p>
              </div>
              <p className="shrink-0 text-xs tabular-nums text-muted">
                {round.count} questions · {round.minutes} min
              </p>
              <Button onClick={round.start} aria-label={`Start ${round.label}`}>
                Start
              </Button>
            </div>
          ))}
        </Card>
        <AdviceList
          title="Before an interview"
          items={INTERVIEW_ADVICE.filter((a) => !a.roles || a.roles.includes(role))}
        />
        <ProjectQuestionList />
      </div>
    </>
  )
}
