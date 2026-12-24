import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { LeaveDialog, LeaveGuard } from '@/components/exam/LeaveGuard'
import { useTimeLeft } from '@/components/exam/useTimeLeft'
import { Button, buttonClass } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Textarea } from '@/components/ui/Field'
import { EmptyState, PageHeader, SectionTitle } from '@/components/ui/Page'
import { Tabs } from '@/components/ui/Tabs'
import { useApp } from '@/context/AppContext'
import { ROUNDS, type Round } from '@/data/interviews'
import { ROLE_MAP, type RoleId } from '@/data/roles'

type Answer = { question: string; answer: string }

/** Follow-ups count as questions of their own. */
const questionsOf = (round: Round) =>
  round.script.flatMap(({ q, followUp }) => (followUp ? [q, followUp] : [q]))

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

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

function Session({ round, onExit }: { round: Round; onExit: () => void }) {
  const { logActivity } = useApp()
  const questions = questionsOf(round)
  const [answers, setAnswers] = useState<Answer[]>([])
  const [draft, setDraft] = useState('')
  const [copied, setCopied] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const question = questions[answers.length]
  const finished = question === undefined
  const seconds = useTimeLeft(round.minutes, !finished)
  const started = answers.length > 0 || draft.trim() !== ''
  const warning = { title: 'Leave this interview?', sub: 'Your answers will be lost.' }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!draft.trim()) return
    if (answers.length === questions.length - 1) logActivity('mock-interview')
    setAnswers((prev) => [...prev, { question, answer: draft.trim() }])
    setDraft('')
  }

  async function copy() {
    await navigator.clipboard.writeText(answers.map((a) => `${a.question}\n${a.answer}`).join('\n\n'))
    setCopied(true)
  }

  if (finished) {
    return (
      <div className="max-w-3xl">
        <PageHeader
          title="Round finished"
          sub={`${round.label}, ${clock(round.minutes * 60 - seconds)} used. Read your answers back and ask a friend what they would push on.`}
        />
        <Answers answers={answers} />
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
          {question}
        </h1>
        <Textarea
          key={answers.length}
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
        </div>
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
  const [picked, setPicked] = useState<RoleId>()
  const [active, setActive] = useState<Round | null>(null)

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

  const role = picked && roles.includes(picked) ? picked : roles[0]
  return (
    <>
      <PageHeader
        title="Mock interview"
        sub="Practise answering against the clock. The questions are fixed and nothing is scored."
        actions={
          roles.length > 1 && (
            <Tabs
              label="Role"
              value={role}
              onChange={setPicked}
              items={roles.map((r) => ({ value: r, label: ROLE_MAP[r].label }))}
            />
          )
        }
      />
      <Card className="divide-y divide-line">
        {ROUNDS[role].map((round) => (
          <div key={round.id} className="flex items-center gap-6 px-5 py-4">
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold">{round.label}</h2>
              <p className="mt-0.5 text-sm text-muted">{round.desc}</p>
            </div>
            <p className="shrink-0 text-xs tabular-nums text-muted">
              {questionsOf(round).length} questions · {round.minutes} min
            </p>
            <Button onClick={() => setActive(round)} aria-label={`Start ${round.label}`}>
              Start
            </Button>
          </div>
        ))}
      </Card>
    </>
  )
}
