import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LoadError } from '@/components/friends/Status'
import { Button, buttonClass } from '@/components/ui/Button'
import { BackLink, PageHeader, SectionTitle, Skeleton } from '@/components/ui/Page'
import { useInterviews, useInterviewStatus } from '@/hooks/useInterviews'
import { useLeaving } from '@/hooks/useLeaving'
import type { RoleId } from '@/data/roles'

type Props = {
  round: { id: string; label: string; desc: string; minutes: number; count: number }
  role: RoleId
}

/** A round before it starts: what will happen, who reads it, and how many are left today. */
export function Before({ round, role }: Props) {
  const navigate = useNavigate()
  const { start } = useInterviews()
  const { status, error, reload } = useInterviewStatus()
  const leaving = useLeaving()
  const [starting, setStarting] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)
  const canStart = Boolean(status?.on && status.interviewsLeftToday > 0)

  async function begin() {
    setStarting(true)
    setRefused(null)
    try {
      navigate(`?interview=${await start({ roundId: round.id, role }, leaving.current.signal)}`, { replace: true })
    } catch (e) {
      setRefused((e as Error).message)
      setStarting(false)
      // It may have been switched off, or the last one used in another window.
      reload()
    }
  }

  const fixed = (variant: 'primary' | 'secondary') => (
    <Link to={`?round=${round.id}&fixed=1`} className={buttonClass(variant)}>
      Use the fixed questions
    </Link>
  )
  const left = status?.interviewsLeftToday

  return (
    <>
      <BackLink to="/mock-interview">Mock interviews</BackLink>
      <PageHeader title={round.label} sub={round.desc} />

      {error ? (
        <div className="max-w-3xl space-y-4">
          <LoadError message={error} onRetry={reload} />
          <p className="text-sm">
            The interviewer needs the server. The round with its fixed questions works without it, and nobody marks your answers.
          </p>
          {fixed('secondary')}
        </div>
      ) : !status ? (
        <div className="max-w-3xl space-y-3" aria-busy aria-label="Loading the interview">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-11" />)}
        </div>
      ) : !canStart ? (
        <div className="max-w-[65ch]">
          <h2 className="text-xl font-semibold">
            {status.on ? 'You’ve used today’s interviews' : 'The interviewer isn’t switched on'}
          </h2>
          <p className="mt-2 text-sm">
            {status.on && 'You get more after midnight. '}
            You can still take this round with fixed questions, against the clock. Nobody follows up on your answers or
            marks them.
          </p>
          <div className="mt-6">{fixed('primary')}</div>
        </div>
      ) : (
        <div className="grid items-start gap-x-14 max-lg:grid-cols-1 max-lg:gap-y-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section>
            <SectionTitle>What will happen</SectionTitle>
            <ul className="divide-y divide-line-soft border-y border-line text-sm *:py-3.5 lg:*:pr-12">
              <li>
                The interviewer asks {round.count} questions in order. After each answer it pushes on the weakest point, at
                most twice, or moves on.
              </li>
              <li>You type your answers. The clock shows {round.minutes} minutes, but nothing is cut off when they run out.</li>
              <li>If you’re stuck, ask for a hint. You get a nudge, not the answer.</li>
              <li>
                Then comes a review: what was wrong, in your own words, and how to fix it. No mark. You can end early and
                still get one, as long as you’ve answered something.
              </li>
            </ul>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Button variant="primary" className="w-36" onClick={begin} disabled={starting}>
                {starting ? 'Starting…' : 'Start interview'}
              </Button>
              {fixed('secondary')}
            </div>
            {refused && <p role="alert" className="mt-3 text-sm text-danger">{refused}</p>}
            <p className="mt-3 text-xs text-muted">
              {left === 1 ? '1 interview' : `${left} interviews`} left today. Claude’s first reply uses one up. With the fixed
              questions, nobody follows up on your answers or marks them.
            </p>
          </section>
          <section>
            <SectionTitle>Where your words go</SectionTitle>
            <div className="space-y-3 border-t border-line pt-3.5 text-sm">
              <p>
                The interviewer is Claude, an AI model made by Anthropic. It gets this round, our notes on it and what
                you type, without your name, roll number or email. Leave out anything private.
              </p>
              <p>We keep no copy of what is said. The conversation and your last ten reviews stay in this browser.</p>
              <p>Claude can be wrong. If a correction looks off, check it.</p>
            </div>
          </section>
        </div>
      )}
    </>
  )
}
