import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, Clock, ShieldAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Challenge } from '@shared/contracts/friends'
import { RoundOutcome } from '@/components/friends/ChallengeOutcome'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Difficulty } from '@/components/ui/Difficulty'
import { Select } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { PageHeader, SectionTitle } from '@/components/ui/Page'
import { Tabs } from '@/components/ui/Tabs'
import { useApp } from '@/context/AppContext'
import type { CodingProblem, CodingRound as Round } from '@/data/coding'
import { phoneToTop, useWide } from '@/hooks/useWide'
import { cn } from '@/lib/cn'
import { keepFocus } from '@/lib/keepFocus'
import { RUN_HERE } from '@/lib/harness'
import { useProctor } from '@/lib/proctor'
import { clock } from '@/lib/time'
import { BackToList } from './BackToList'
import { isJudged, keepRound, keptRounds, problemsOf, submissionOf, type EndedRound } from './endedRounds'
import { Gate } from './Gate'
import { LeaveGuard } from './LeaveGuard'
import { awaitJudge, mark, type Marks } from './marks'
import { ProblemStatement, SolverPane, score, useSolver } from './ProblemPanel'
import { RoundReport } from './RoundReport'
import { useDrafts } from './useDrafts'
import { useServiceDown } from './useServiceDown'
import { useTimeLeft } from './useTimeLeft'

/** The clock, fullscreen gate and violation counter. Solving is in `ProblemPanel.tsx`, the report in `RoundReport.tsx`. */
export function CodingRound({ round, challenge }: { round: Round; challenge?: Challenge }) {
  const { profile, done, toggleDone, logActivity } = useApp()
  const problems = useMemo(() => problemsOf(round), [round])

  const [earlier] = useState(
    () => !challenge && keptRounds(profile.rollNo).find((r) => !r.challenge && r.round.id === round.id),
  )
  const [phase, setPhase] = useState<'gate' | 'live' | 'marking' | 'done'>('gate')
  const seconds = useTimeLeft(round.minutes, phase === 'live')
  const [idx, setIdx] = useState(0)
  const wide = useWide()
  /** What a phone shows, one at a time. */
  const [side, setSide] = useState<'problem' | 'code'>('problem')
  const [confirmEnd, setConfirmEnd] = useState(false)
  const [marks, setMarks] = useState<Marks>({ subs: {}, unjudged: {} })
  const { subs, unjudged } = marks
  const [ended, setEnded] = useState<EndedRound | null>(null)
  const isOver = ended !== null
  // Whether fullscreen was really granted. A browser can offer it and then refuse, and we must not
  // demand back what we never had.
  const [fullscreenHeld, setFullscreenHeld] = useState(false)
  const startedAt = useRef(0)

  const proctor = useProctor(phase === 'live')

  const solver = useSolver((p, report, attempt) => {
    setMarks((now) => mark(now, p.id, report, attempt))
    const { passed, total } = score(report)
    // toggleDone also counts toward today, so solving again must not call it.
    if (passed === total && !done.includes(p.id)) toggleDone(p.id)
  }, profile.rollNo, useDrafts())
  const down = useServiceDown(phase === 'gate')
  const problem = problems[idx]

  const keep = (next: EndedRound) => {
    keepRound(profile.rollNo, next)
    setEnded(next)
  }

  const view = useRef<HTMLDivElement>(null)

  const finish = () => {
    proctor.leave()
    phoneToTop()
    const { tabSwitches, fullscreenExits, blockedPastes } = proctor
    const { sent } = solver
    const waiting = solver.busy === 'submit'
    if (!waiting) solver.cancel()
    // What the judge still has counts as not judged until it answers, so leaving now doesn't lose it.
    const soFar = waiting && sent ? awaitJudge(marks, sent.problemId, sent.attempt) : marks
    keep({
      ...soFar,
      id: challenge?.id ?? crypto.randomUUID(),
      round,
      challenge,
      startedAt: startedAt.current,
      endedAt: Date.now(),
      durationSecs: round.minutes * 60 - seconds,
      tabSwitches,
      fullscreenExits,
      blockedPastes,
    })
    setPhase(waiting ? 'marking' : 'done')
  }

  useEffect(() => {
    if (phase === 'live' && seconds === 0) finish()
  }, [phase, seconds])

  useEffect(() => {
    if (phase !== 'marking' || solver.busy) return
    keep({ ...ended!, ...marks })
    setPhase('done')
  }, [phase, solver.busy])

  useEffect(() => {
    if (isOver) logActivity('mock-exam')
  }, [isOver, logActivity])

  useEffect(() => {
    if (phase !== 'live') return
    document.body.style.overflow = 'hidden'
    // The page behind stays where it is, and Tab would go through all of it.
    const behind = document.getElementById('root')
    if (behind) behind.inert = true
    view.current!.focus()
    return () => {
      document.body.style.overflow = ''
      if (behind) behind.inert = false
      keepFocus()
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
      ...(wide ? ['switch to another tab'] : ['switch to another tab or app', 'lock the screen']),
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
            : wide
              ? 'This browser has no fullscreen mode, so the round runs in the window.'
              : 'This browser can’t show a page in fullscreen, so the round runs without it. The rest is the same.',
          `Your report counts each time you ${counted.length > 1 ? `${counted.slice(0, -1).join(', ')} or ${counted.at(-1)}` : counted[0]}.`,
          'Submitting a problem doesn’t end the round. Only submitted problems are scored.',
          'If you leave or the page reloads before the round ends, your code and submissions are lost.',
          'Your report and the code you submit stay in My attempts.',
        ]}
        start={proctor.supported ? 'Enter fullscreen and start' : 'Start'}
        onStart={begin}
      >
        {!wide && (
          <p className="max-w-prose rounded-xl bg-surface-2 px-4 py-3 text-sm">
            <span className="font-semibold">A laptop is better for this round.</span> You type code against the clock, and
            that is slow on a phone. You can still take it here.
          </p>
        )}
        {down && (
          <p role="status" className="max-w-prose rounded-xl bg-surface-2 px-4 py-3 text-sm">
            <span className="font-semibold">Only {RUN_HERE} run right now.</span> The outside service that runs the other
            languages is down. If you submit in one of them, this round has no score until the service is back
            {challenge && `, and ${challenge.opponent.name} doesn’t get your score before that`}.
          </p>
        )}
        {earlier && (
          <section>
            <SectionTitle>Your last try at this round</SectionTitle>
            {isJudged(earlier) ? (
              <RoundOutcome round={submissionOf(earlier)} />
            ) : (
              <p className="text-sm">
                The judge hasn’t answered for all of it yet.{' '}
                <Link to={`/attempts/${earlier.id}`} className="link">
                  Open it
                </Link>{' '}
                to have your code judged again.
              </p>
            )}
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
        <PageHeader title={round.title} sub="The round is over." />
        <p role="status" className="text-sm">
          Waiting for the judge to finish your last submission, which can take up to a minute. If you leave, you can
          open this round again in My attempts.
        </p>
      </>
    )
  }

  if (ended) {
    return (
      <>
        <BackToList inChallenge={challenge !== undefined} />
        <RoundReport ended={ended} />
      </>
    )
  }

  const low = seconds < 300
  const isCovered = fullscreenHeld && !proctor.fullscreen
  const flagCount = proctor.tabSwitches + proctor.fullscreenExits + proctor.blockedPastes
  const submitted = problems.filter((p) => subs[p.id] || unjudged[p.id]).length
  const stateOf = (p: CodingProblem) =>
    subs[p.id]?.solved ? 'solved' : unjudged[p.id] ? 'submitted, not judged' : subs[p.id] ? 'attempted, not solved' : 'not attempted'

  // Into <body>, because a transform on an ancestor would trap `position: fixed` inside it.
  return createPortal(
    <div ref={view} tabIndex={-1} className="fixed inset-0 z-40 flex flex-col bg-bg outline-none max-lg:pb-(--keyboard)">
      <LeaveGuard title="Leave this round?" sub="Your code and submissions here will be lost, and you will have to start again." />

      {/* On an upright phone, what to look at goes on a second line. */}
      <header inert={isCovered} className="flex h-12 shrink-0 items-center gap-3 bg-nav px-6 text-nav-ink max-lg:h-auto max-lg:gap-2 max-lg:px-(--edge) max-lg:pb-1 max-lg:pt-[calc(0.25rem+env(safe-area-inset-top))] max-sm:flex-wrap max-sm:gap-y-1">
        <span className={cn('shrink-0 text-xs font-semibold max-lg:min-w-0 max-lg:flex-1 max-lg:truncate', flagCount > 0 && 'max-sm:hidden')}>
          {round.title}
        </span>

        {wide ? (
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
        ) : (
          <div className="flex items-center gap-2 text-ink max-sm:order-last max-sm:basis-full">
            <Tabs
              label="Problem or code"
              value={side}
              onChange={setSide}
              items={[
                { value: 'problem', label: 'Problem' },
                { value: 'code', label: 'Your code' },
              ]}
            />
            {problems.length > 1 && (
              <div className="min-w-0 flex-1 sm:w-44">
                <Select
                  aria-label="Which problem"
                  value={idx}
                  onChange={(e) => {
                    setIdx(Number(e.target.value))
                    setSide('problem')
                  }}
                >
                  {problems.map((p, i) => (
                    <option key={p.id} value={i}>
                      {i + 1}. {p.title}{subs[p.id]?.solved ? ', solved' : (subs[p.id] || unjudged[p.id]) && ', tried'}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>
        )}

        {flagCount > 0 && (
          <span
            className="flex shrink-0 items-center gap-1.5 text-2xs text-nav-ink max-sm:flex-1"
            title="Tab switches, fullscreen exits and blocked pastes"
          >
            <ShieldAlert className="size-3.5 text-nav-accent" />
            {flagCount} in your report
          </span>
        )}

        <span
          className={cn(
            'flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-semibold tabular-nums',
            low ? 'bg-nav-low text-nav-low-fg' : 'bg-nav-2',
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

      <div inert={isCovered} className="grid min-h-0 flex-1 max-lg:grid-cols-1 max-lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {/* Both stay on the page, so that nothing typed or run is lost. */}
        <div className={!wide && side !== 'problem' ? 'hidden' : 'contents'}>
          <ProblemStatement key={problem.id} problem={problem} index={idx + 1} className="border-line lg:border-r" />
        </div>
        <div className={!wide && side !== 'code' ? 'hidden' : 'contents'}>
          <SolverPane
            problem={problem}
            solver={solver}
            inRound
            blockPaste={round.blockPaste}
            onBlockedPaste={proctor.countBlockedPaste}
            className="flex"
          />
        </div>
      </div>

      {isCovered && (
        <div className="absolute inset-0 z-50 grid place-items-center bg-surface-2 p-6">
          <Card className="max-w-sm p-6 text-center">
            <p className="text-base font-semibold">You left fullscreen</p>
            <p className="mt-1.5 text-sm text-muted">
              The clock is still running. This is exit {proctor.fullscreenExits} in your report.
            </p>
            <Button
              variant="primary"
              className="mt-4 w-full"
              autoFocus
              onClick={async () => {
                view.current!.focus()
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
