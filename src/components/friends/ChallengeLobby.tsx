import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { RoundSubmission } from '@shared/contracts/attempts'
import type { ExamPaper } from '@shared/contracts/exams'
import type { Challenge } from '@shared/contracts/friends'
import { unsent } from '@/components/exam/unsent'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { useApp } from '@/context/AppContext'
import { RoundOutcome } from './ChallengeOutcome'
import { dayAndTime, stageOf, statusLine } from './challengeState'
import { findPaper, scoreLine, type Paper } from './papers'
import { LoadError, RowSkeletons } from './Status'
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
  const exams = useApi<ExamPaper[]>('/exams')
  const now = useNow()
  const { rollNo } = useApp().profile
  const [saved] = useState(() => unsent<RoundSubmission>(rollNo, id))

  if (!data || !exams.data) {
    const failed = error ?? exams.error
    const retry = () => Promise.all([reload(), exams.reload()])
    return failed ? <LoadError message={failed} onRetry={retry} /> : <RowSkeletons rows={2} />
  }

  const challenge = data.find((c) => c.id === id)
  if (!challenge) {
    return <Lobby title="Challenge not found">It may have been cancelled, or it belongs to another account.</Lobby>
  }
  const paper = findPaper(exams.data, challenge.examId)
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
      {saved && paper.kind === 'mcq' ? (
        <>
          <p>Your answers are saved in this browser but haven't been sent yet.</p>
          <Button variant="primary" onClick={() => onStart(challenge, paper)}>Send your answers</Button>
        </>
      ) : saved?.problems && !challenge.mine ? (
        <RoundOutcome challenge={challenge} round={saved} />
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
              <p>You both get the same questions. You can submit once, and your score is sent when you finish.</p>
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
