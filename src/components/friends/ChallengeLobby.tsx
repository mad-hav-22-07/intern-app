import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { Challenge } from '@shared/contracts/friends'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { useApp } from '@/context/AppContext'
import { ChallengeOutcome } from './ChallengeOutcome'
import { dayAndTime, stageOf, statusLine } from './challengeState'
import { findPaper, scoreLine, type Paper } from './papers'
import { LoadError, RowSkeletons } from './Status'
import { unsentResult } from './unsentResult'
import { useApi, useNow } from './useApi'

/** What `/mock-exam?challenge=<id>` shows before the paper starts, or instead of it. */
export function ChallengeLobby({
  id,
  onStart,
}: {
  id: string
  onStart: (challenge: Challenge, paper: Paper) => void
}) {
  const { data, error, reload } = useApi<Challenge[]>('/friends/challenges')
  const now = useNow()
  const { rollNo } = useApp().profile
  const [unsent] = useState(() => unsentResult(rollNo, id))

  if (!data) return error ? <LoadError message={error} onRetry={reload} /> : <RowSkeletons rows={2} />

  const challenge = data.find((c) => c.id === id)
  if (!challenge) {
    return <Lobby title="Challenge not found">It may have been cancelled, or it belongs to another account.</Lobby>
  }
  const paper = findPaper(challenge.examId)
  if (!paper) {
    return (
      <Lobby title="This paper is no longer on the site">
        Ask {challenge.opponent.name} to pick another one.
      </Lobby>
    )
  }

  const { title, minutes } = paper.kind === 'mcq' ? paper.exam : paper.round
  const stage = stageOf(challenge, now)
  return (
    <Lobby title={title}>
      <p>
        With {challenge.opponent.name}. {minutes} minutes.{' '}
        {Date.parse(challenge.startsAt) > now ? 'Starts' : 'Started'} {dayAndTime(challenge.startsAt, now)}.
      </p>
      {unsent && !challenge.mine ? (
        <ChallengeOutcome challenge={challenge} result={unsent} />
      ) : (
        <>
          <p className="text-ink">{statusLine(challenge, now)}</p>
          {challenge.mine && <p className="tabular-nums">You: {scoreLine(challenge.examId, challenge.mine)}</p>}
          {challenge.theirs && (
            <p className="tabular-nums">{challenge.opponent.name}: {scoreLine(challenge.examId, challenge.theirs)}</p>
          )}
          {stage === 'upcoming' && <p>The start button appears here when it's time.</p>}
          {stage === 'ready' && (
            <>
              <p>You get one attempt, and the clock doesn't pause. Your score is sent when you finish.</p>
              <Button variant="primary" onClick={() => onStart(challenge, paper)}>Start</Button>
            </>
          )}
        </>
      )}
    </Lobby>
  )
}

function Lobby({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="mx-auto max-w-xl p-6">
      <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
      <div className="mt-2 space-y-3 text-sm text-muted">{children}</div>
      <Link to="/friends?tab=challenges" className="mt-5 inline-block text-sm text-accent hover:underline">
        Back to challenges
      </Link>
    </Card>
  )
}
