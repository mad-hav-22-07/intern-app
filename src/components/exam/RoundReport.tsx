import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { RoundOutcome } from '@/components/friends/ChallengeOutcome'
import { dayAndTime } from '@/components/friends/challengeState'
import { duration } from '@/components/friends/papers'
import { Button } from '@/components/ui/Button'
import { PageHeader, SectionTitle } from '@/components/ui/Page'
import { Sideways } from '@/components/ui/Sideways'
import { useApp } from '@/context/AppContext'
import { LANGS, type CodingProblem } from '@/data/coding'
import { useWide } from '@/hooks/useWide'
import { cn } from '@/lib/cn'
import { fmtMicros } from '@/lib/harness'
import { runCases } from '@/lib/judge'
import { forgetRound, isJudged, keepRound, problemsOf, submissionOf, type EndedRound } from './endedRounds'
import { mark, type Submission } from './marks'
import { PythonWait, score, type Attempt } from './ProblemPanel'
import { ReviewFrame, Score } from './ReviewFrame'
import { Inline } from './Statement'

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

function Code({ title, code }: { title: string; code: string }) {
  return (
    <details className="group">
      <summary className="w-fit cursor-pointer list-none text-xs text-muted hover:text-ink">
        <ChevronRight className="mr-1 inline size-3.5 transition-transform group-open:rotate-90" />
        {title}
      </summary>
      <div className="mt-2">
        <Sideways className="max-h-32 overflow-auto rounded-lg border border-line bg-surface-2 px-3 py-2 max-lg:max-h-80">
          <pre className="w-max font-mono text-2xs leading-5">{code}</pre>
        </Sideways>
      </div>
    </details>
  )
}

/** A coding round that is over but not on the server yet, right after it or days later. */
export function RoundReport({ ended }: { ended: EndedRound }) {
  const { profile, done, toggleDone } = useApp()
  const wide = useWide()
  const [report, setReport] = useState(ended)
  const [judging, setJudging] = useState<string | null>(null)
  /** The problem whose code was just sent again, without an answer. */
  const [stillDown, setStillDown] = useState<string | null>(null)
  const { round, challenge, subs, unjudged, startedAt, durationSecs } = report
  const problems = problemsOf(round)

  const judgeAgain = async (p: CodingProblem) => {
    const attempt = unjudged[p.id]
    setJudging(p.id)
    setStillDown(null)
    const answer = await runCases(attempt.lang, attempt.code, p.signature, p.cases, attempt.cppStandard)
    const next = { ...report, ...mark(report, p.id, answer, attempt) }
    keepRound(profile.rollNo, next)
    setReport(next)
    setJudging(null)
    if (answer.judgeDown) setStillDown(p.id)
    const { passed, total } = score(answer)
    if (passed === total && !done.includes(p.id)) toggleDone(p.id)
  }

  const saveAlone = () => {
    const next = { ...report, id: crypto.randomUUID(), challenge: undefined }
    keepRound(profile.rollNo, next)
    forgetRound(profile.rollNo, report.id)
    setReport(next)
  }

  const passedTests = problems.reduce((n, p) => n + (subs[p.id]?.passed ?? 0), 0)
  const totalTests = problems.reduce((n, p) => n + p.cases.length, 0)
  const when = ({ sentAt }: Attempt) => duration(Math.round((sentAt - startedAt) / 1000))

  return (
    <>
      <PageHeader title={round.title} sub="Your report, problem by problem." />
      <div className="mb-8">
        {isJudged(report) ? (
          <RoundOutcome key={report.id} challenge={challenge} round={submissionOf(report)} onSaveAlone={saveAlone} />
        ) : (
          <div role="status" className="max-w-[80ch] space-y-1 text-sm">
            <p>
              The judge hasn’t answered for everything you submitted. You can leave: until it has, this round stays in My
              attempts in this browser.
            </p>
            {challenge && (
              <p>
                {Date.now() < Date.parse(challenge.closesAt)
                  ? `${challenge.opponent.name} gets your score once it has. The challenge closes ${dayAndTime(challenge.closesAt, Date.now())}, so come back before then.`
                  : `The challenge has closed, so your score may be too late for ${challenge.opponent.name}.`}
              </p>
            )}
          </div>
        )}
      </div>
      <ReviewFrame
        aside={
          <Score
            score={passedTests}
            total={totalTests}
            unit={isJudged(report) ? 'test cases passed' : 'test cases passed so far'}
            facts={[
              ['Problems solved', `${problems.filter((p) => subs[p.id]?.solved).length} of ${problems.length}`],
              ['Time taken', `${duration(durationSecs)} of ${round.minutes}m`],
              [wide ? 'Tab switches' : 'Tab or app switches', `${report.tabSwitches}`],
              // An iPhone has no fullscreen to leave.
              ...(wide || document.fullscreenEnabled ? [['Fullscreen exits', `${report.fullscreenExits}`] as [string, string]] : []),
              ...(round.blockPaste ? [['Blocked pastes', `${report.blockedPastes}`] as [string, string]] : []),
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
                  <div className="flex items-center justify-between gap-4 rounded-xl bg-surface-2 px-4 py-3 max-sm:flex-col max-sm:items-start max-sm:gap-3">
                    {judging === p.id && waiting.lang === 'python' ? (
                      <PythonWait />
                    ) : (
                      <p role="status" className="text-sm">
                        {stillDown === p.id
                          ? 'The judge still isn’t answering. Your code is kept here, so you can try again later.'
                          : `The judge didn’t answer for what you submitted at ${when(waiting)}.`}
                      </p>
                    )}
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
                  <a href={p.origin.url} target="_blank" rel="noreferrer" className={cn('link', sub?.solved && 'tap')}>
                    {sub?.solved ? 'See other ways to solve it' : 'Read about the original'} on {p.origin.source}
                  </a>
                </p>
                {sub && <Code title="Your submission" code={sub.attempt.code} />}
                {waiting && <Code title="Your submission, not judged" code={waiting.code} />}
              </li>
            )
          })}
        </ol>
      </ReviewFrame>
    </>
  )
}
