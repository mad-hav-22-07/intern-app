import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Clock, Flag } from 'lucide-react'
import type { ExamPaper, ExamQuestion, ExamSubmission, StartedExam } from '@shared/contracts/exams'
import type { Challenge } from '@shared/contracts/friends'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Modal } from '@/components/ui/Modal'
import { SectionTitle } from '@/components/ui/Page'
import { useApp } from '@/context/AppContext'
import { api } from '@/lib/api'
import { cn } from '@/lib/cn'
import { McqResult } from './McqResult'
import { QuestionText } from './QuestionText'
import { unsent } from './unsent'

/** One attempt at a paper. If an earlier attempt was never sent, it goes straight to sending that. */
export function McqPaper({
  paper,
  challenge,
  onExit,
}: {
  paper: ExamPaper
  challenge?: Challenge
  onExit: () => void
}) {
  const { logActivity, profile } = useApp()
  const challengeId = challenge?.id
  const [submission, setSubmission] = useState(() =>
    unsent<ExamSubmission>(profile.rollNo, challengeId ?? paper.id),
  )
  const [started, setStarted] = useState<StartedExam | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tries, setTries] = useState(0)
  const finished = submission !== null

  useEffect(() => {
    if (finished) return
    let current = true
    setError(null)
    api.post<StartedExam>(`/exams/${paper.id}/start`, { challengeId }).then(
      (exam) => current && setStarted(exam),
      (e: Error) => current && setError(e.message),
    )
    return () => {
      current = false
    }
  }, [paper.id, challengeId, tries, finished])

  if (submission) return <McqResult paper={paper} submission={submission} onExit={onExit} />

  if (!started) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={onExit}><ArrowLeft className="size-4" /> Back</Button>
        {error ? <LoadError message={error} onRetry={() => setTries((n) => n + 1)} /> : <RowSkeletons />}
      </div>
    )
  }

  // Sitting a paper counts toward today, whether it was submitted or timed out.
  const finish = (answers: ExamSubmission['answers'], durationSecs: number) => {
    const { seed, version } = started
    setSubmission({ seed, version, answers, durationSecs, challengeId })
    logActivity('mock-exam')
  }
  return (
    <Live
      questions={started.questions}
      minutes={paper.minutes}
      label={challenge ? `Challenge with ${challenge.opponent.name}` : 'Individual'}
      onFinish={finish}
    />
  )
}

function Live({
  questions,
  minutes,
  label,
  onFinish,
}: {
  questions: ExamQuestion[]
  minutes: number
  label: string
  onFinish: (answers: ExamSubmission['answers'], durationSecs: number) => void
}) {
  const [idx, setIdx] = useState(0)
  const [picked, setPicked] = useState<(number | null)[]>(() => questions.map(() => null))
  const [flagged, setFlagged] = useState<number[]>([])
  // Questions opened, including those left blank.
  const [visited, setVisited] = useState([0])
  // Counted from a fixed end time, because browsers slow the timers of a hidden tab.
  const [endsAt] = useState(() => Date.now() + minutes * 60_000)
  const [seconds, setSeconds] = useState(minutes * 60)
  const [confirm, setConfirm] = useState(false)

  useEffect(() => {
    const t = setInterval(() => setSeconds(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))), 1000)
    return () => clearInterval(t)
  }, [endsAt])

  const submit = () => onFinish(picked, minutes * 60 - seconds)
  useEffect(() => {
    if (seconds === 0) submit()
  }, [seconds])

  const go = (i: number) => {
    setIdx(i)
    setVisited((v) => (v.includes(i) ? v : [...v, i]))
  }

  const q = questions[idx]
  const isFlagged = flagged.includes(idx)
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0')
  const ss = String(seconds % 60).padStart(2, '0')
  const answered = picked.filter((p) => p !== null).length
  const stateOf = (i: number) =>
    flagged.includes(i) ? 'flagged' : picked[i] !== null ? 'answered' : visited.includes(i) ? 'skipped' : 'unvisited'
  const states = questions.map((_, i) => stateOf(i))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Badge tone="neutral">{label}</Badge>
        <div className="flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 py-1.5">
          <Clock className={cn('size-3.5', seconds < 60 ? 'text-danger' : 'text-accent')} />
          <span className={cn('tabular-nums text-sm', seconds < 60 && 'text-danger')}>{mm}:{ss}</span>
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_260px]">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] uppercase tracking-wider text-muted">
              Question {idx + 1} of {questions.length}
            </p>
            <button
              onClick={() => setFlagged((f) => (isFlagged ? f.filter((x) => x !== idx) : [...f, idx]))}
              className={cn('flex items-center gap-1.5 text-[11px] transition-colors', isFlagged ? 'text-warn' : 'text-muted hover:text-ink')}
            >
              <Flag className="size-3.5" fill={isFlagged ? 'currentColor' : 'none'} />
              {isFlagged ? 'Flagged' : 'Flag for review'}
            </button>
          </div>

          <div className="mt-3 text-[15px]"><QuestionText question={q} /></div>

          <div className="mt-5 space-y-2">
            {q.options.map((o, i) => (
              <button
                key={i}
                onClick={() => setPicked((all) => all.map((p, at) => (at === idx ? i : p)))}
                aria-pressed={picked[idx] === i}
                className={cn(
                  'flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-[13px] transition-colors',
                  picked[idx] === i ? 'border-accent/55 bg-accent-soft text-accent' : 'border-line bg-surface-2 hover:border-accent/30',
                )}
              >
                <span className={cn('grid size-6 shrink-0 place-items-center rounded-lg border tabular-nums text-[11px]', picked[idx] === i ? 'border-accent bg-accent text-accent-fg' : 'border-line')}>
                  {String.fromCharCode(65 + i)}
                </span>
                <span className="min-w-0 break-words">{o}</span>
              </button>
            ))}
          </div>

          <div className="mt-6 flex items-center justify-between gap-3 border-t border-line pt-4">
            <Button variant="ghost" onClick={() => go(idx - 1)} disabled={idx === 0}>
              <ArrowLeft className="size-4" /> Previous
            </Button>
            {idx === questions.length - 1 ? (
              <Button variant="primary" onClick={() => setConfirm(true)}>Submit exam</Button>
            ) : (
              <Button variant="primary" onClick={() => go(idx + 1)}>
                Next <ArrowRight className="size-4" />
              </Button>
            )}
          </div>
        </Card>

        <Card className="p-4">
          <SectionTitle>Question palette</SectionTitle>
          <div className={cn('grid', questions.length > 40 ? 'grid-cols-8 gap-1' : 'grid-cols-5 gap-1.5')}>
            {states.map((state, i) => (
              <button
                key={i}
                onClick={() => go(i)}
                aria-current={i === idx ? 'true' : undefined}
                aria-label={`Question ${i + 1}, ${state}${i === idx ? ', current' : ''}`}
                className={cn(
                  'grid aspect-square place-items-center border tabular-nums transition-colors',
                  questions.length > 40 ? 'rounded-md text-[11px]' : 'rounded-lg text-xs',
                  i === idx ? 'border-accent bg-accent text-accent-fg' : PALETTE[state],
                )}
              >
                {i + 1}
              </button>
            ))}
          </div>
          <div className="mt-3.5 space-y-1.5 border-t border-line pt-3 text-[11px] text-muted">
            <p><span className="mr-1.5 inline-block size-2 rounded-sm bg-accent" />Answered · {answered}</p>
            <p><span className="mr-1.5 inline-block size-2 rounded-sm bg-warn" />Flagged · {flagged.length}</p>
            <p>
              <span className="mr-1.5 inline-block size-2 rounded-sm bg-danger" />
              Visited, skipped · {states.filter((s) => s === 'skipped').length}
            </p>
            <p><span className="mr-1.5 inline-block size-2 rounded-sm bg-line" />Not visited · {questions.length - visited.length}</p>
          </div>
          <Button variant="secondary" size="sm" className="mt-3.5 w-full" onClick={() => setConfirm(true)}>
            Submit exam
          </Button>
        </Card>
      </div>

      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Submit exam?"
        sub={`${answered} of ${questions.length} answered · ${flagged.length} flagged`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>Keep working</Button>
            <Button variant="primary" onClick={submit}>Submit</Button>
          </>
        }
      />
    </div>
  )
}

const PALETTE = {
  flagged: 'border-warn/50 bg-warn/10 text-warn',
  answered: 'border-accent/40 bg-accent-soft text-accent',
  skipped: 'border-danger/40 bg-danger/10 text-danger',
  unvisited: 'border-line bg-surface-2 text-muted',
}
