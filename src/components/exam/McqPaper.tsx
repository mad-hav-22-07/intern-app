import { useEffect, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Flag } from 'lucide-react'
import type { ExamPaper, ExamQuestion, ExamSubmission, StartedExam } from '@shared/contracts/exams'
import type { Challenge } from '@shared/contracts/friends'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { PageHeader, SectionTitle } from '@/components/ui/Page'
import { useApp } from '@/context/AppContext'
import { api } from '@/lib/api'
import { cn } from '@/lib/cn'
import { BackToList } from './BackToList'
import { Gate } from './Gate'
import { LeaveGuard } from './LeaveGuard'
import { McqResult } from './McqResult'
import { QuestionText } from './QuestionText'
import { TimeLeft } from './TimeLeft'
import { keepUnsent, unsent } from './unsent'
import { useTimeLeft } from './useTimeLeft'

/** One attempt at a paper. If an earlier attempt was never sent, it goes straight to sending that. */
export function McqPaper({ paper, challenge }: { paper: ExamPaper; challenge?: Challenge }) {
  const { profile } = useApp()
  const challengeId = challenge?.id
  const slot = challengeId ?? paper.id
  const [submission, setSubmission] = useState(() => unsent<ExamSubmission>(profile.rollNo, slot))
  // The lobby of a challenge has already asked.
  const [begun, setBegun] = useState(challenge !== undefined)
  const [started, setStarted] = useState<StartedExam | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tries, setTries] = useState(0)
  const loading = begun && submission === null

  useEffect(() => {
    if (!loading) return
    let current = true
    setError(null)
    api.post<StartedExam>(`/exams/${paper.id}/start`, { challengeId }).then(
      (exam) => current && setStarted(exam),
      (e: Error) => current && setError(e.message),
    )
    return () => {
      current = false
    }
  }, [paper.id, challengeId, tries, loading])

  if (submission) return <McqResult paper={paper} submission={submission} />

  if (!begun) {
    return (
      <Gate
        title={paper.title}
        sub={`${paper.questionCount} questions in ${paper.minutes} minutes. You get new ones each time.`}
        rules={[
          'The clock starts when you press Start. When it runs out, whatever you have answered is marked.',
          'Each right answer is one mark, and a wrong one costs nothing here.',
          'You can skip a question, flag it, and come back in any order.',
          'If you leave before submitting, your answers are lost.',
          'Afterwards you see the answer to every question and why, and it stays in My attempts.',
        ]}
        start="Start"
        onStart={() => setBegun(true)}
      />
    )
  }

  if (!started) {
    return (
      <>
        <BackToList inChallenge={challenge !== undefined} />
        <PageHeader title={paper.title} />
        {error ? <LoadError message={error} onRetry={() => setTries((n) => n + 1)} /> : <RowSkeletons />}
      </>
    )
  }

  const finish = (answers: ExamSubmission['answers'], durationSecs: number) => {
    const { seed, version } = started
    const finished = { seed, version, answers, durationSecs, challengeId }
    keepUnsent(profile.rollNo, slot, finished)
    setSubmission(finished)
  }
  return (
    <Live
      questions={started.questions}
      minutes={paper.minutes}
      title={paper.title}
      opponent={challenge?.opponent.name}
      onFinish={finish}
    />
  )
}

function Live({
  questions,
  minutes,
  title,
  opponent,
  onFinish,
}: {
  questions: ExamQuestion[]
  minutes: number
  title: string
  opponent?: string
  onFinish: (answers: ExamSubmission['answers'], durationSecs: number) => void
}) {
  const [idx, setIdx] = useState(0)
  const [picked, setPicked] = useState<(number | null)[]>(() => questions.map(() => null))
  const [flagged, setFlagged] = useState<number[]>([])
  // Questions opened, including those left blank.
  const [visited, setVisited] = useState([0])
  const seconds = useTimeLeft(minutes)
  const [confirm, setConfirm] = useState(false)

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
  const answered = picked.filter((p) => p !== null).length
  const states = questions.map((_, i) => (picked[i] !== null ? 'answered' : visited.includes(i) ? 'skipped' : 'not seen'))
  const skipped = states.filter((s) => s === 'skipped').length

  return (
    <>
      <LeaveGuard title="Leave this paper?" sub="Your answers will be lost, and starting again draws new questions." />
      <PageHeader
        title={title}
        sub={`${opponent ? `Challenge with ${opponent}. ` : ''}${answered} of ${questions.length} answered.`}
        actions={<TimeLeft seconds={seconds} />}
      />

      <div className="grid items-start gap-x-14 max-lg:grid-cols-1 max-lg:gap-y-10 lg:grid-cols-[minmax(0,1fr)_15rem] border-t border-line pt-6">
        <div className="max-w-3xl">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">
              Question {idx + 1} of {questions.length}
            </h2>
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={isFlagged}
              onClick={() => setFlagged((f) => (isFlagged ? f.filter((x) => x !== idx) : [...f, idx]))}
              className={cn('-mr-3', isFlagged && 'text-warn hover:text-warn')}
            >
              <Flag className="size-3.5" fill={isFlagged ? 'currentColor' : 'none'} />
              {isFlagged ? 'Flagged' : 'Flag to come back'}
            </Button>
          </div>

          <div className="mt-3 text-base"><QuestionText question={q} /></div>

          <div className="mt-6 space-y-2">
            {q.options.map((o, i) => {
              const isPicked = picked[idx] === i
              return (
                <button
                  key={i}
                  onClick={() => setPicked((all) => all.map((p, at) => (at === idx ? i : p)))}
                  aria-pressed={isPicked}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors duration-150',
                    isPicked ? 'border-mark bg-mark-soft font-medium' : 'border-line hover:border-control hover:bg-surface-2',
                  )}
                >
                  <span className={cn('grid size-6 shrink-0 place-items-center rounded-lg border text-2xs', isPicked ? 'border-mark bg-mark text-mark-fg' : 'border-line text-muted')}>
                    {String.fromCharCode(65 + i)}
                  </span>
                  <span className="min-w-0 break-words">{o}</span>
                </button>
              )
            })}
          </div>

          <div className="mt-8 flex items-center justify-between gap-3">
            <Button onClick={() => go(idx - 1)} disabled={idx === 0}>
              <ArrowLeft className="size-4" /> Previous
            </Button>
            {idx === questions.length - 1 ? (
              <Button variant="primary" onClick={() => setConfirm(true)}>Submit paper</Button>
            ) : (
              <Button variant="primary" onClick={() => go(idx + 1)}>
                Next <ArrowRight className="size-4" />
              </Button>
            )}
          </div>
        </div>

        <aside aria-label="All questions">
          <SectionTitle>All questions</SectionTitle>
          <div className={cn('grid', questions.length > 40 ? 'grid-cols-8 gap-1' : 'grid-cols-6 gap-1.5')}>
            {states.map((state, i) => {
              const hasFlag = flagged.includes(i)
              return (
                <button
                  key={i}
                  onClick={() => go(i)}
                  aria-current={i === idx ? 'true' : undefined}
                  aria-label={`Question ${i + 1}, ${state}${hasFlag ? ', flagged' : ''}`}
                  className={cn(
                    'relative grid aspect-square place-items-center border text-xs tabular-nums transition-colors duration-150',
                    questions.length > 40 ? 'rounded-md text-2xs' : 'rounded-lg',
                    STATE[state],
                    i === idx && 'outline-2 outline-offset-1 outline-mark',
                  )}
                >
                  {i + 1}
                  {hasFlag && (
                    <span className="absolute -right-1.5 -top-1.5 rounded-full bg-surface p-0.5 text-warn">
                      <Flag className="size-3" fill="currentColor" />
                    </span>
                  )}
                </button>
              )
            })}
          </div>
          <ul className="mt-4 space-y-1.5 text-xs text-muted">
            <Key state="answered">{answered} answered</Key>
            <Key state="skipped">{skipped} skipped</Key>
            <Key state="not seen">{questions.length - answered - skipped} not seen yet</Key>
            <li className="flex items-center gap-2 tabular-nums">
              <Flag aria-hidden className="size-3.5 text-warn" fill="currentColor" /> {flagged.length} flagged
            </li>
          </ul>
          <Button className="mt-6 w-full" onClick={() => setConfirm(true)}>
            Submit paper
          </Button>
        </aside>
      </div>

      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Submit paper?"
        sub={`${answered} of ${questions.length} answered · ${flagged.length} flagged`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>Keep working</Button>
            <Button variant="primary" onClick={submit}>Submit</Button>
          </>
        }
      />
    </>
  )
}

function Key({ state, children }: { state: keyof typeof STATE; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2 tabular-nums">
      <span aria-hidden className={cn('size-3.5 rounded-sm border', STATE[state])} />
      {children}
    </li>
  )
}

const STATE = {
  answered: 'border-mark bg-mark text-mark-fg',
  skipped: 'border-control',
  'not seen': 'border-transparent bg-line-soft text-muted',
}
