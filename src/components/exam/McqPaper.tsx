import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Flag } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { ExamPaper, ExamSubmission, StartedExam } from '@shared/contracts/exams'
import type { Challenge } from '@shared/contracts/friends'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { PageHeader, SectionTitle } from '@/components/ui/Page'
import { useApp } from '@/context/AppContext'
import { phoneToTop, useWide } from '@/hooks/useWide'
import { api } from '@/lib/api'
import { cn } from '@/lib/cn'
import { keepFocus } from '@/lib/keepFocus'
import { clock } from '@/lib/time'
import { BackToList } from './BackToList'
import { Gate } from './Gate'
import { LeaveGuard } from './LeaveGuard'
import { McqResult } from './McqResult'
import { QuestionText } from './QuestionText'
import { TimeLeft } from './TimeLeft'
import { forgetOpen, keepOpen, keepUnsent, latestOf, openKey, openPaper, unsent, type OpenPaper } from './unsent'
import { useTimeLeft } from './useTimeLeft'

/** With less than this for each question, the next one comes by itself. */
const QUICK_SECS = 15
const isQuick = ({ minutes, questionCount }: ExamPaper) => (minutes * 60) / questionCount < QUICK_SECS

/** One attempt at a paper. It carries on with one under way, and goes straight to sending one that never was. */
export function McqPaper({ paper, challenge }: { paper: ExamPaper; challenge?: Challenge }) {
  const { profile } = useApp()
  const challengeId = challenge?.id
  const slot = challengeId ?? paper.id
  const [submission, setSubmission] = useState(() => unsent<ExamSubmission>(profile.rollNo, slot))
  const [open, setOpen] = useState(() => openPaper(profile.rollNo, slot))
  // The lobby of a challenge has already asked.
  const [begun, setBegun] = useState(challenge !== undefined || open !== null)
  const [isSentElsewhere, setSentElsewhere] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tries, setTries] = useState(0)
  const loading = begun && submission === null && open === null

  useEffect(() => {
    if (!loading) return
    const leaving = new AbortController()
    setError(null)
    // Nothing is saved by it, so it can stop with the page.
    api.post<StartedExam>(`/exams/${paper.id}/start`, { challengeId }, leaving.signal).then(
      (started) => {
        if (leaving.signal.aborted) return
        const picked = started.questions.map(() => null)
        const fresh = { paper, challenge, started, startedAt: Date.now(), idx: 0, picked, flagged: [], visited: [0] }
        // Another tab may have started it since this page loaded.
        const current = openPaper(profile.rollNo, slot) ?? fresh
        keepOpen(profile.rollNo, current)
        setOpen(current)
      },
      (e: Error) => !leaving.signal.aborted && setError(e.message),
    )
    return () => leaving.abort()
  }, [paper, challenge, challengeId, profile.rollNo, slot, tries, loading])

  if (submission) return <McqResult paper={paper} submission={submission} />

  if (isSentElsewhere) {
    return (
      <>
        <BackToList inChallenge={challenge !== undefined} />
        <PageHeader title={paper.title} />
        <p role="status" className="max-w-xl text-sm">
          This paper was handed in from another tab. The result is there, and in{' '}
          <Link to={`/attempts?role=${paper.role}`} className="link">My attempts</Link> once it has been marked.
        </p>
      </>
    )
  }

  if (!begun) {
    return (
      <Gate
        title={paper.title}
        sub={`${paper.questionCount} questions in ${paper.minutes} minutes. You get new ones each time.`}
        rules={[
          'The clock starts when you press Start. When it runs out, whatever you have answered is marked.',
          'Each right answer is one mark, and a wrong one costs nothing here.',
          'You can skip a question, flag it, and come back in any order.',
          ...(isQuick(paper) ? ['Picking an answer brings up the next question. On a keyboard, 1 to 4 pick one too.'] : []),
          'If you leave or the page reloads, your answers stay in this browser, but the clock keeps running.',
          'Afterwards you see the answer to every question and why, and it stays in My attempts.',
        ]}
        start="Start"
        onStart={() => {
          setBegun(true)
          phoneToTop()
        }}
      />
    )
  }

  if (!open) {
    return (
      <>
        <BackToList inChallenge={challenge !== undefined} />
        <PageHeader title={paper.title} />
        {error ? <LoadError message={error} onRetry={() => setTries((n) => n + 1)} /> : <RowSkeletons />}
      </>
    )
  }

  const finish = (answers: ExamSubmission['answers'], durationSecs: number) => {
    const { seed, version } = open.started
    const finished = { seed, version, answers, durationSecs, challengeId }
    keepUnsent(profile.rollNo, slot, finished)
    forgetOpen(profile.rollNo, slot)
    keepFocus()
    setSubmission(finished)
    phoneToTop()
  }
  return <Live open={open} onFinish={finish} onSentElsewhere={() => setSentElsewhere(true)} />
}

function Live({
  open,
  onFinish,
  onSentElsewhere,
}: {
  open: OpenPaper
  onFinish: (answers: ExamSubmission['answers'], durationSecs: number) => void
  onSentElsewhere: () => void
}) {
  const { paper, challenge, started, startedAt } = open
  const { minutes } = paper
  const { questions } = started
  const { rollNo } = useApp().profile
  // `visited` has the questions opened, including those left blank.
  const [{ idx, picked, flagged, visited }, setWork] = useState(open)
  const seconds = useTimeLeft(minutes, true, startedAt)
  const [confirm, setConfirm] = useState(false)
  const wide = useWide()
  /** Only on a phone, where all the questions are in a dialog. */
  const [listing, setListing] = useState(false)
  const column = useRef<HTMLDivElement>(null)
  const shownIdx = useRef(idx)

  // Another tab may hold newer answers to this paper, so every change and the end start from the saved copy.
  const change = (changesTo: (latest: OpenPaper) => Partial<OpenPaper>) => {
    const latest = latestOf(rollNo, open)
    if (!latest) return onSentElsewhere()
    const next = { ...latest, idx, ...changesTo(latest) }
    keepOpen(rollNo, next)
    setWork(next)
  }

  const submit = () => {
    const latest = latestOf(rollNo, open)
    if (latest) onFinish(latest.picked, minutes * 60 - seconds)
    else onSentElsewhere()
  }
  useEffect(() => {
    if (seconds === 0) submit()
  }, [seconds])

  // Shows what another tab saved, but stays at this one's question.
  useEffect(() => {
    const onStorage = ({ key }: StorageEvent) => {
      if (key !== openKey(rollNo, challenge?.id ?? paper.id)) return
      const latest = latestOf(rollNo, open)
      if (latest) setWork((mine) => ({ ...latest, idx: mine.idx }))
      else onSentElsewhere()
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [rollNo, open])

  const at = (i: number, { visited }: OpenPaper) => ({ idx: i, visited: visited.includes(i) ? visited : [...visited, i] })
  const go = (i: number) => change((latest) => at(i, latest))

  const pick = (i: number) =>
    change((latest) => ({
      picked: latest.picked.map((p, n) => (n === idx ? i : p)),
      ...(isQuick(paper) && idx < questions.length - 1 && at(idx + 1, latest)),
    }))

  useEffect(() => {
    if (!isQuick(paper)) return
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('[aria-modal]')) return
      const i = ['1', '2', '3', '4'].indexOf(e.key)
      if (i >= 0 && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) pick(i)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [idx])

  // On a phone each question starts at the same place, under the clock.
  useEffect(() => {
    if (shownIdx.current === idx) return
    shownIdx.current = idx
    if (!wide) column.current!.scrollIntoView()
  }, [idx])

  const q = questions[idx]
  const isFlagged = flagged.includes(idx)
  const answered = picked.filter((p) => p !== null).length
  const states = questions.map((_, i) => (picked[i] !== null ? 'answered' : visited.includes(i) ? 'skipped' : 'not seen'))
  const skipped = states.filter((s) => s === 'skipped').length

  const all = (
    <>
      <div
        className={cn(
          'grid max-lg:grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] max-lg:gap-1.5',
          questions.length > 40 ? 'grid-cols-8 gap-1' : 'grid-cols-6 gap-1.5',
        )}
      >
        {states.map((state, i) => {
          const hasFlag = flagged.includes(i)
          return (
            <button
              key={i}
              onClick={() => {
                go(i)
                setListing(false)
              }}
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
    </>
  )

  return (
    <>
      <LeaveGuard title="Leave this paper?" sub="Your answers stay in this browser, but the clock keeps running. Open the paper again to carry on." />
      <PageHeader
        title={paper.title}
        sub={`${challenge ? `Challenge with ${challenge.opponent.name}. ` : ''}${answered} of ${questions.length} answered.`}
        actions={wide && <TimeLeft seconds={seconds} />}
      />

      <div className="grid items-start gap-x-14 max-lg:grid-cols-1 max-lg:gap-y-10 lg:grid-cols-[minmax(0,1fr)_15rem] border-t border-line lg:pt-6">
        <div ref={column} className="max-w-3xl max-lg:min-h-[calc(100dvh-var(--bar))] max-lg:pb-16 low:pb-0">
          <div className="flex items-center justify-between max-lg:sticky max-lg:top-(--bar) max-lg:z-10 max-lg:-mx-(--edge) max-lg:gap-3 max-lg:border-b max-lg:border-line max-lg:bg-bg max-lg:px-(--edge) max-lg:py-1">
            <h2 aria-live="polite" className="text-sm font-semibold">
              Question {idx + 1} of {questions.length}
            </h2>
            {!wide && (
              <p role="timer" className={cn('ml-auto text-base font-semibold tabular-nums', seconds < 60 && 'text-danger')}>
                {clock(seconds)} <span className="text-xs font-normal text-muted">left</span>
              </p>
            )}
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={isFlagged}
              onClick={() => change(({ flagged }) => ({ flagged: isFlagged ? flagged.filter((x) => x !== idx) : [...flagged, idx] }))}
              className={cn('-mr-3 max-lg:w-23', isFlagged && 'text-warn hover:text-warn')}
            >
              <Flag className="size-3.5" fill={isFlagged ? 'currentColor' : 'none'} />
              {isFlagged ? 'Flagged' : wide ? 'Flag to come back' : 'Flag'}
            </Button>
          </div>

          <div className="mt-3 text-base max-lg:mt-5"><QuestionText question={q} /></div>

          <div className="mt-6 space-y-2">
            {q.options.map((o, i) => {
              const isPicked = picked[idx] === i
              return (
                <button
                  key={i}
                  // The second click of a double click would answer the question that has just come up.
                  onClick={(e) => e.detail < 2 && pick(i)}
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

          <div className="mt-8 flex items-center justify-between gap-3 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-10 max-lg:gap-2 max-lg:border-t max-lg:border-line max-lg:bg-surface max-lg:px-(--edge) max-lg:pb-[calc(0.5rem+var(--safe-bottom))] max-lg:pt-2 low:static low:border-t-0 low:px-0">
            <Button
              onClick={() => {
                // It is about to be switched off, and Button would take the focus back at the next question.
                if (idx === 1) keepFocus()
                go(idx - 1)
              }}
              disabled={idx === 0}
              className="max-sm:px-3"
            >
              <ArrowLeft className="size-4 max-sm:hidden" /> Previous
            </Button>
            {!wide && (
              <Button variant="ghost" onClick={() => setListing(true)} className="max-sm:px-2">All questions</Button>
            )}
            {idx === questions.length - 1 ? (
              <Button variant="primary" onClick={() => setConfirm(true)} className="max-sm:px-3">Submit paper</Button>
            ) : (
              <Button variant="primary" onClick={() => go(idx + 1)}>
                Next <ArrowRight className="size-4 max-sm:hidden" />
              </Button>
            )}
          </div>
        </div>

        {wide && (
          <aside aria-label="All questions">
            <SectionTitle>All questions</SectionTitle>
            {all}
            <Button className="mt-6 w-full" onClick={() => setConfirm(true)}>
              Submit paper
            </Button>
          </aside>
        )}
      </div>

      <Modal
        open={listing}
        onClose={() => setListing(false)}
        title="All questions"
        footer={
          <Button
            onClick={() => {
              setListing(false)
              setConfirm(true)
            }}
          >
            Submit paper
          </Button>
        }
      >
        {all}
      </Modal>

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
