import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, CheckCircle2, ChevronRight, Clock, ExternalLink, ShieldAlert } from 'lucide-react'
import { MAX_CODE, type RoundSubmission } from '@shared/contracts/attempts'
import type { Challenge } from '@shared/contracts/friends'
import { RoundOutcome } from '@/components/friends/ChallengeOutcome'
import { duration } from '@/components/friends/papers'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHead } from '@/components/ui/Card'
import { Difficulty } from '@/components/ui/Difficulty'
import { Modal } from '@/components/ui/Modal'
import { SectionTitle } from '@/components/ui/Page'
import { Progress, Ring } from '@/components/ui/Progress'
import { useApp } from '@/context/AppContext'
import { LANGS, PROBLEM_MAP, type CodingProblem, type CodingRound as Round } from '@/data/coding'
import { cn } from '@/lib/cn'
import { fmtMicros } from '@/lib/harness'
import { runCases, type RunReport } from '@/lib/judge'
import { useProctor } from '@/lib/proctor'
import { LeaveGuard } from './LeaveGuard'
import { ProblemStatement, SolverPane, Val, score, useSolver, type Attempt } from './ProblemPanel'
import { ResultFacts } from './ResultFacts'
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

function ResultBadge({ sub, unjudged }: { sub?: Submission; unjudged: boolean }) {
  if (sub?.solved) return <Badge tone="accent">Accepted</Badge>
  if (sub?.passed) return <Badge tone="warn">Partial</Badge>
  if (unjudged) return <Badge tone="warn">Not judged</Badge>
  return sub ? <Badge tone="danger">Failed</Badge> : <Badge>Not attempted</Badge>
}

/** The clock, fullscreen gate, violation counter and report. Solving itself is in `ProblemPanel.tsx`. */
export function CodingRound({
  round,
  challenge,
  onExit,
}: {
  round: Round
  challenge?: Challenge
  onExit: () => void
}) {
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

  const back = (
    <Button variant="ghost" size="sm" onClick={onExit}>
      <ArrowLeft className="size-4" /> {challenge ? 'Back to challenges' : 'Back to all papers'}
    </Button>
  )

  if (phase === 'gate') {
    return (
      <div className="space-y-5">
        {back}

        {earlier && (
          <Card className="mx-auto max-w-2xl p-5">
            <h2 className="mb-1 text-sm font-semibold">Your last try at this round</h2>
            <RoundOutcome round={earlier} />
          </Card>
        )}

        <Card className="mx-auto max-w-2xl">
          <CardHead
            title={round.title}
            sub={`${problems.length} ${problems.length === 1 ? 'problem' : 'problems'} · ${round.minutes} minutes · ${round.difficulty}`}
          />
          <div className="space-y-5 p-5 pt-4">
            <p className="text-sm text-muted">
              {proctor.supported
                ? 'This round runs in fullscreen. If you leave fullscreen the clock keeps running, and the problem is covered until you go back.'
                : 'This browser has no fullscreen mode, so the round runs in the window.'}
            </p>

            <div>
              <SectionTitle>Counted in your report</SectionTitle>
              <ul className="list-disc space-y-1 pl-4 text-sm text-muted">
                <li>Each time you switch to another tab.</li>
                {proctor.supported && <li>Each time you leave fullscreen.</li>}
                {round.blockPaste && <li>Each time you try to paste into the editor, which is blocked in this round.</li>}
              </ul>
            </div>

            <div>
              <SectionTitle>Problems</SectionTitle>
              <ol className="divide-y divide-line border-y border-line">
                {problems.map((p, i) => (
                  <li key={p.id} className="flex items-center gap-3 py-2.5 text-sm">
                    <span className="tabular-nums text-muted">{i + 1}.</span>
                    <span className="min-w-0 flex-1">{p.title}</span>
                    <Difficulty level={p.difficulty} />
                  </li>
                ))}
              </ol>
            </div>

            <Button
              variant="primary"
              size="lg"
              className="w-full"
              onClick={async () => {
                setFullscreenHeld(await proctor.enter())
                proctor.reset()
                startedAt.current = Date.now()
                setPhase('live')
              }}
            >
              {proctor.supported ? 'Enter fullscreen and start' : 'Start'}
            </Button>
            <p className="text-center text-2xs text-muted">
              Submitting a problem doesn't end the round. Only submitted problems are scored.
            </p>
          </div>
        </Card>
      </div>
    )
  }

  if (phase === 'marking') {
    return (
      <Card className="mx-auto max-w-xl p-6">
        <LeaveGuard title="Leave before the report?" sub="Your last submission is still being judged." />
        <h1 className="text-base font-semibold">{round.title}</h1>
        <p role="status" className="mt-2 text-sm text-muted">
          The round is over. Waiting for the judge to finish your last submission, which can take up to 30 seconds.
        </p>
      </Card>
    )
  }

  if (phase === 'done') {
    const solvedCount = problems.filter((p) => subs[p.id]?.solved).length
    const passedTests = problems.reduce((n, p) => n + (subs[p.id]?.passed ?? 0), 0)
    const totalTests = problems.reduce((n, p) => n + p.cases.length, 0)
    const pct = Math.round((passedTests / totalTests) * 100)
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
      <div className="space-y-5">
        {!allJudged && (
          <LeaveGuard
            title="Leave before everything is judged?"
            sub={`The code you submitted isn't saved.${challenge ? ` ${challenge.opponent.name} hasn't been sent your score.` : ''}`}
          />
        )}
        {back}

        <Card>
          <CardHead title="Round report" sub={round.title} />
          <div className="grid gap-6 p-5 pt-4 lg:grid-cols-[auto_1fr]">
            <Ring value={pct} label={`${solvedCount}/${problems.length}`} sub={`${pct}%`} />
            <div className="space-y-3.5">
              <ResultFacts
                facts={[
                  ['Problems solved', `${solvedCount} of ${problems.length}`],
                  ['Test cases passed', `${passedTests} of ${totalTests}`],
                  ['Time taken', `${duration(elapsed)} of ${round.minutes}m`],
                  ['Tab switches', `${proctor.tabSwitches}`],
                  ['Fullscreen exits', `${proctor.fullscreenExits}`],
                  ...(round.blockPaste ? [['Blocked pastes', `${proctor.blockedPastes}`] as [string, string]] : []),
                ]}
              />
              {allJudged ? (
                <RoundOutcome challenge={challenge} round={submission()} />
              ) : (
                <p role="status" className="text-sm text-muted">
                  {challenge ? `Your score goes to ${challenge.opponent.name}` : 'This round is saved'} once every
                  submission below has been judged.
                </p>
              )}
            </div>
          </div>
        </Card>

        {problems.map((p) => {
          const sub = subs[p.id]
          const waiting = unjudged[p.id]
          const attempt = sub?.attempt ?? waiting
          return (
            <Card key={p.id}>
              <CardHead
                title={p.title}
                sub={
                  attempt
                    ? [
                        sub && `${sub.passed}/${sub.total} test cases`,
                        sub && fmtMicros(sub.us),
                        `submitted at ${when(attempt)}`,
                        LANGS.find((l) => l.id === attempt.lang)?.label,
                      ]
                        .filter(Boolean)
                        .join(' · ')
                    : 'Never submitted'
                }
                action={<ResultBadge sub={sub} unjudged={!!waiting} />}
              />
              <div className="space-y-3 p-5 pt-3.5">
                {sub && <Progress value={Math.round((sub.passed / sub.total) * 100)} />}
                {waiting && (
                  <div className="flex items-center justify-between gap-4 rounded-lg bg-surface-2 px-3.5 py-3">
                    <p className="text-sm">The judge didn't answer for what you submitted at {when(waiting)}.</p>
                    <Button size="sm" disabled={judging !== null} onClick={() => judgeAgain(p)} className="w-32">
                      {judging === p.id ? 'Judging…' : 'Judge it again'}
                    </Button>
                  </div>
                )}
                <div className="rounded-lg bg-surface-2 p-3.5">
                  <p className="text-xs font-medium">Where to go next</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    {sub?.solved ? (
                      'Read the discussion on the original for other ways to solve it.'
                    ) : (
                      <Inline text={p.hints[p.hints.length - 1]} />
                    )}
                  </p>
                  <a
                    href={p.origin.url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2.5 inline-flex items-center gap-1.5 text-xs text-accent hover:underline"
                  >
                    {p.origin.source} · {p.origin.title} <ExternalLink className="size-3" />
                  </a>
                </div>
                {attempt && (
                  <details className="group">
                    <summary className="cursor-pointer list-none text-xs text-muted hover:text-ink">
                      <ChevronRight className="mr-1 inline size-3.5 transition-transform group-open:rotate-90" />
                      Your submission
                    </summary>
                    <Val>{attempt.code}</Val>
                  </details>
                )}
              </div>
            </Card>
          )
        })}
      </div>
    )
  }

  const mm = String(Math.floor(seconds / 60)).padStart(2, '0')
  const ss = String(seconds % 60).padStart(2, '0')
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
                i === idx ? 'bg-nav-2 text-nav-ink' : 'text-nav-muted hover:text-nav-ink',
              )}
            >
              {subs[p.id]?.solved ? (
                <CheckCircle2 className="size-3.5 text-nav-accent" />
              ) : (
                <span className={cn('size-1.5 rounded-full', subs[p.id] || unjudged[p.id] ? 'bg-warn' : 'bg-nav-line')} />
              )}
              {i + 1}. {p.title}
            </button>
          ))}
        </div>

        {flagCount > 0 && (
          <span
            className="flex shrink-0 items-center gap-1.5 rounded-lg border border-warn/40 px-2 py-1 text-2xs text-warn"
            title="Tab switches, fullscreen exits and blocked pastes"
          >
            <ShieldAlert className="size-3.5" />
            {flagCount}
          </span>
        )}

        <span
          className={cn(
            'flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs tabular-nums',
            low ? 'border-danger/50 text-danger' : 'border-nav-line text-nav-ink',
          )}
        >
          <Clock className="size-3.5" />
          <span>{mm}:{ss}</span>
        </span>

        <button
          onClick={() => setConfirmEnd(true)}
          className="shrink-0 rounded-lg border border-nav-line px-2.5 py-1.5 text-2xs text-nav-muted transition-colors hover:text-nav-ink"
        >
          End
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
        sub={`${submitted} of ${problems.length} problems submitted · ${mm}:${ss} left on the clock`}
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
