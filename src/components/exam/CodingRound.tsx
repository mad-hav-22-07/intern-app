import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, ChevronRight, Clock, ShieldAlert } from 'lucide-react'
import { MAX_CODE, type RoundSubmission } from '@shared/contracts/attempts'
import type { Challenge } from '@shared/contracts/friends'
import { RoundOutcome } from '@/components/friends/ChallengeOutcome'
import { duration } from '@/components/friends/papers'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Difficulty } from '@/components/ui/Difficulty'
import { Modal } from '@/components/ui/Modal'
import { PageHeader, SectionTitle } from '@/components/ui/Page'
import { useApp } from '@/context/AppContext'
import { LANGS, PROBLEM_MAP, type CodingProblem, type CodingRound as Round } from '@/data/coding'
import { cn } from '@/lib/cn'
import { fmtMicros } from '@/lib/harness'
import { runCases, type RunReport } from '@/lib/judge'
import { useProctor } from '@/lib/proctor'
import { clock } from '@/lib/time'
import { BackToList } from './BackToList'
import { Gate } from './Gate'
import { LeaveGuard } from './LeaveGuard'
import { ProblemStatement, SolverPane, Val, score, useSolver, type Attempt } from './ProblemPanel'
import { ReviewFrame, Score } from './ReviewFrame'
import { Inline } from './Statement'
import { unsent } from './unsent'
import { useTimeLeft } from './useTimeLeft'

type Submission = {
  attempt: Attempt
  passed: number
  total: number
  solved: boolean
  /** Total microseconds inside the student's function across all cases. */
  us: number
}

function Result({ sub, unjudged }: { sub?: Submission; unjudged: boolean }) {
  const [word, tone] = sub?.solved
    ? ['Accepted', 'text-correct']
    : sub?.passed
      ? ['Partial', 'text-warn']
      : unjudged
        ? ['Not judged', 'text-warn']
        : sub
          ? ['Failed', 'text-danger']
          : ['Not attempted', 'text-muted']
  return <p className={cn('shrink-0 text-xs font-medium', tone)}>{word}</p>
}

/** The clock, fullscreen gate, violation counter and report. Solving itself is in `ProblemPanel.tsx`. */
export function CodingRound({ round, challenge }: { round: Round; challenge?: Challenge }) {
  const { profile, done, toggleDone, logActivity } = useApp()
  const problems = useMemo(
    () => round.problemIds.map((id) => PROBLEM_MAP[id]).filter(Boolean) as CodingProblem[],
    [round.problemIds],
  )

  const [id] = useState(() => challenge?.id ?? crypto.randomUUID())
  // The lobby sends a challenge's.
  const [earlier] = useState(() => (challenge ? null : unsent<RoundSubmission>(profile.rollNo, round.id)))
  const [phase, setPhase] = useState<'gate' | 'live' | 'marking' | 'done'>('gate')
  const seconds = useTimeLeft(round.minutes, phase === 'live')
  const [idx, setIdx] = useState(0)
  const [confirmEnd, setConfirmEnd] = useState(false)
  const [subs, setSubs] = useState<Record<string, Submission>>({})
  /** The latest submission of each problem that the judge failed to answer. */
  const [unjudged, setUnjudged] = useState<Record<string, Attempt>>({})
  const [judging, setJudging] = useState<string | null>(null)
  // Whether fullscreen was really granted. A browser can offer it and then refuse, and we must not
  // demand back what we never had.
  const [fullscreenHeld, setFullscreenHeld] = useState(false)
  const startedAt = useRef(0)

  const proctor = useProctor(phase === 'live')
  const elapsed = round.minutes * 60 - seconds

  const record = (p: CodingProblem, report: RunReport, attempt: Attempt) => {
    if (report.judgeDown) {
      if (!subs[p.id]?.solved) setUnjudged((all) => ({ ...all, [p.id]: attempt }))
      return
    }
    const { passed, total } = score(report)
    const us = report.cases.reduce((n, c) => n + c.us, 0)
    setUnjudged(({ [p.id]: _, ...rest }) => rest)
    setSubs((all) => {
      const prev = all[p.id]
      // Keep the best submission, and the newer of two equal ones.
      if (prev && prev.passed > passed) return all
      return { ...all, [p.id]: { attempt, passed, total, solved: passed === total, us } }
    })
    // toggleDone also counts toward today, so solving again must not call it.
    if (passed === total && !done.includes(p.id)) toggleDone(p.id)
  }

  const solver = useSolver(record)
  const problem = problems[idx]

  const judgeAgain = async (p: CodingProblem) => {
    const attempt = unjudged[p.id]
    setJudging(p.id)
    record(p, await runCases(attempt.lang, attempt.code, p.signature, p.cases, attempt.cppStandard), attempt)
    setJudging(null)
  }

  const finish = () => {
    proctor.leave()
    if (solver.busy === 'submit') return setPhase('marking')
    solver.cancel()
    setPhase('done')
  }

  useEffect(() => {
    if (phase === 'live' && seconds === 0) finish()
  }, [phase, seconds])

  useEffect(() => {
    if (phase === 'marking' && !solver.busy) setPhase('done')
  }, [phase, solver.busy])

  useEffect(() => {
    if (phase === 'done') logActivity('mock-exam')
  }, [phase, logActivity])

  useEffect(() => {
    if (phase !== 'live') return
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
    }
  }, [phase])

  if (phase === 'gate') {
    const begin = async () => {
      setFullscreenHeld(await proctor.enter())
      proctor.reset()
      startedAt.current = Date.now()
      setPhase('live')
    }
    const counted = [
      'switch to another tab',
      proctor.supported && 'leave fullscreen',
      round.blockPaste && 'try to paste into the editor, which is blocked in this round',
    ].filter((what) => what !== false)
    return (
      <Gate
        inChallenge={challenge !== undefined}
        title={round.title}
        sub={`${problems.length} ${problems.length === 1 ? 'problem' : 'problems'} in ${round.minutes} minutes, the same each time.`}
        rules={[
          proctor.supported
            ? 'The round runs in fullscreen. If you leave fullscreen the clock keeps running, and the problem is covered until you go back.'
            : 'This browser has no fullscreen mode, so the round runs in the window.',
          `Your report counts each time you ${counted.length > 1 ? `${counted.slice(0, -1).join(', ')} or ${counted.at(-1)}` : counted[0]}.`,
          'Submitting a problem doesn’t end the round. Only submitted problems are scored.',
          'Your report and the code you submit stay in My attempts.',
        ]}
        start={proctor.supported ? 'Enter fullscreen and start' : 'Start'}
        onStart={begin}
      >
        {earlier && (
          <section>
            <SectionTitle>Your last try at this round</SectionTitle>
            <RoundOutcome round={earlier} />
          </section>
        )}
        <section>
          <SectionTitle>Problems</SectionTitle>
          <ol className="divide-y divide-line-soft border-t border-line">
            {problems.map((p, i) => (
              <li key={p.id} className="flex min-h-11 items-center gap-4 py-2.5 text-sm">
                <span className="w-4 tabular-nums text-muted">{i + 1}</span>
                <span className="min-w-0 flex-1 font-medium">{p.title}</span>
                <Difficulty level={p.difficulty} />
              </li>
            ))}
          </ol>
        </section>
      </Gate>
    )
  }

  if (phase === 'marking') {
    return (
      <>
        <LeaveGuard title="Leave before the report?" sub="Your last submission is still being judged." />
        <PageHeader title={round.title} sub="The round is over." />
        <p role="status" className="text-sm">
          Waiting for the judge to finish your last submission, which can take up to 30 seconds.
        </p>
      </>
    )
  }

  if (phase === 'done') {
    const solvedCount = problems.filter((p) => subs[p.id]?.solved).length
    const passedTests = problems.reduce((n, p) => n + (subs[p.id]?.passed ?? 0), 0)
    const totalTests = problems.reduce((n, p) => n + p.cases.length, 0)
    const allJudged = Object.keys(unjudged).length === 0
    const submission = (): RoundSubmission => ({
      id,
      inChallenge: challenge !== undefined,
      paperId: round.id,
      title: round.title,
      role: round.role,
      minutes: round.minutes,
      durationSecs: elapsed,
      problems: problems.map((p) => {
        const sub = subs[p.id]
        return {
          problemId: p.id,
          title: p.title,
          submitted: sub ? { lang: sub.attempt.lang, code: sub.attempt.code.slice(0, MAX_CODE) } : null,
          passed: sub?.passed ?? 0,
          total: sub?.total ?? p.cases.length,
        }
      }),
    })
    const when = ({ sentAt }: Attempt) => duration(Math.round((sentAt - startedAt.current) / 1000))

    return (
      <>
        {!allJudged && (
          <LeaveGuard
            title="Leave before everything is judged?"
            sub={`The code you submitted isn't saved.${challenge ? ` ${challenge.opponent.name} hasn't been sent your score.` : ''}`}
          />
        )}
        <BackToList inChallenge={challenge !== undefined} />
        <PageHeader title={round.title} sub="Your report, problem by problem." />
        <div className="mb-8">
          {allJudged ? (
            <RoundOutcome challenge={challenge} round={submission()} />
          ) : (
            <p role="status" className="text-sm">
              {challenge ? `Your score goes to ${challenge.opponent.name}` : 'This round is saved'} once every submission
              below has been judged.
            </p>
          )}
        </div>
        <ReviewFrame
          aside={
            <Score
              score={passedTests}
              total={totalTests}
              unit="test cases passed"
              facts={[
                ['Problems solved', `${solvedCount} of ${problems.length}`],
                ['Time taken', `${duration(elapsed)} of ${round.minutes}m`],
                ['Tab switches', `${proctor.tabSwitches}`],
                ['Fullscreen exits', `${proctor.fullscreenExits}`],
                ...(round.blockPaste ? [['Blocked pastes', `${proctor.blockedPastes}`] as [string, string]] : []),
              ]}
            />
          }
        >
          <SectionTitle>Problems</SectionTitle>
          <ol className="divide-y divide-line-soft border-t border-line">
            {problems.map((p) => {
              const sub = subs[p.id]
              const waiting = unjudged[p.id]
              const attempt = sub?.attempt ?? waiting
              return (
                <li key={p.id} className="space-y-3 py-6">
                  <div className="flex items-start justify-between gap-6">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold">{p.title}</h3>
                      <p className="mt-0.5 text-xs tabular-nums text-muted">
                        {attempt
                          ? [
                              sub && `${sub.passed} of ${sub.total} test cases`,
                              sub && fmtMicros(sub.us),
                              `submitted at ${when(attempt)}`,
                              LANGS.find((l) => l.id === attempt.lang)?.label,
                            ]
                              .filter(Boolean)
                              .join(' · ')
                          : 'Never submitted'}
                      </p>
                    </div>
                    <Result sub={sub} unjudged={!!waiting} />
                  </div>
                  {waiting && (
                    <div className="flex items-center justify-between gap-4 rounded-xl bg-surface-2 px-4 py-3">
                      <p className="text-sm">The judge didn't answer for what you submitted at {when(waiting)}.</p>
                      <Button size="sm" disabled={judging !== null} onClick={() => judgeAgain(p)} className="w-32">
                        {judging === p.id ? 'Judging…' : 'Judge it again'}
                      </Button>
                    </div>
                  )}
                  <p className="max-w-[70ch] text-sm">
                    {!sub?.solved && (
                      <>
                        <span className="font-medium">Next time: </span>
                        <Inline text={p.hints[p.hints.length - 1]} />{' '}
                      </>
                    )}
                    <a href={p.origin.url} target="_blank" rel="noreferrer" className="link">
                      {sub?.solved ? 'See other ways to solve it' : 'Read about the original'} on {p.origin.source}
                    </a>
                  </p>
                  {attempt && (
                    <details className="group">
                      <summary className="w-fit cursor-pointer list-none text-xs text-muted hover:text-ink">
                        <ChevronRight className="mr-1 inline size-3.5 transition-transform group-open:rotate-90" />
                        Your submission
                      </summary>
                      <div className="mt-2">
                        <Val>{attempt.code}</Val>
                      </div>
                    </details>
                  )}
                </li>
              )
            })}
          </ol>
        </ReviewFrame>
      </>
    )
  }

  const low = seconds < 300
  const flagCount = proctor.tabSwitches + proctor.fullscreenExits + proctor.blockedPastes
  const submitted = problems.filter((p) => subs[p.id] || unjudged[p.id]).length
  const stateOf = (p: CodingProblem) =>
    subs[p.id]?.solved ? 'solved' : unjudged[p.id] ? 'submitted, not judged' : subs[p.id] ? 'attempted, not solved' : 'not attempted'

  // Into <body>, because a transform on an ancestor would trap `position: fixed` inside it.
  return createPortal(
    <div className="fixed inset-0 z-40 flex flex-col bg-bg">
      <LeaveGuard title="Leave this round?" sub="Your code and submissions here will be lost, and you will have to start again." />

      <header className="flex shrink-0 items-center gap-3 border-b border-nav-line bg-nav px-4 py-2.5 text-nav-ink">
        <span className="shrink-0 text-xs font-semibold">{round.title}</span>

        <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
          {problems.map((p, i) => (
            <button
              key={p.id}
              onClick={() => setIdx(i)}
              aria-current={i === idx ? 'true' : undefined}
              aria-label={`Problem ${i + 1}, ${p.title}, ${stateOf(p)}`}
              className={cn(
                'flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-2xs transition-colors',
                i === idx ? 'bg-nav-on text-nav-ink' : 'text-nav-muted hover:text-nav-ink',
              )}
            >
              {subs[p.id]?.solved ? (
                <CheckCircle2 className="size-3.5 text-nav-correct" />
              ) : (
                <span className={cn('size-2 rounded-full border border-nav-muted', (subs[p.id] || unjudged[p.id]) && 'bg-nav-muted')} />
              )}
              {i + 1}. {p.title}
            </button>
          ))}
        </div>

        {flagCount > 0 && (
          <span
            className="flex shrink-0 items-center gap-1.5 text-2xs text-nav-ink"
            title="Tab switches, fullscreen exits and blocked pastes"
          >
            <ShieldAlert className="size-3.5 text-nav-accent" />
            {flagCount} in your report
          </span>
        )}

        <span
          className={cn(
            'flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-semibold tabular-nums',
            low ? 'bg-surface text-danger' : 'bg-nav-2',
          )}
        >
          <Clock className="size-3.5" />
          <span>{clock(seconds)}</span>
        </span>

        <button
          onClick={() => setConfirmEnd(true)}
          className="shrink-0 rounded-lg border border-nav-muted px-3 py-1.5 text-xs font-medium transition-colors hover:bg-nav-2"
        >
          End round
        </button>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,42%)_minmax(0,58%)]">
        <ProblemStatement key={problem.id} problem={problem} index={idx + 1} className="border-r border-line" />
        <SolverPane
          problem={problem}
          solver={solver}
          blockPaste={round.blockPaste}
          onBlockedPaste={proctor.countBlockedPaste}
          className="flex"
        />
      </div>

      {fullscreenHeld && !proctor.fullscreen && (
        <div className="absolute inset-0 z-50 grid place-items-center bg-surface-2 p-6">
          <Card className="max-w-sm p-6 text-center">
            <p className="text-base font-semibold">You left fullscreen</p>
            <p className="mt-1.5 text-sm text-muted">
              The clock is still running. This is exit {proctor.fullscreenExits} in your report.
            </p>
            <Button
              variant="primary"
              className="mt-4 w-full"
              onClick={async () => {
                // If refused, stop asking, or the overlay would trap them.
                if (!(await proctor.enter())) setFullscreenHeld(false)
              }}
            >
              Back to fullscreen
            </Button>
            <button
              onClick={() => setConfirmEnd(true)}
              className="mt-3 text-xs text-muted underline-offset-2 hover:text-ink hover:underline"
            >
              End the round instead
            </button>
          </Card>
        </div>
      )}

      <Modal
        open={confirmEnd}
        onClose={() => setConfirmEnd(false)}
        title="End the round?"
        sub={`${submitted} of ${problems.length} problems submitted · ${clock(seconds)} left on the clock`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmEnd(false)}>Keep working</Button>
            <Button variant="primary" onClick={() => { setConfirmEnd(false); finish() }}>
              End and see the report
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Only submitted problems are scored.
          {solver.busy === 'submit' && ' The one being judged now still counts.'}
        </p>
      </Modal>
    </div>,
    document.body,
  )
}
