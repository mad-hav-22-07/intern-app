import { useState, type ReactNode } from 'react'
import type { RoundSubmission } from '@shared/contracts/attempts'
import type { ExamPaper } from '@shared/contracts/exams'
import type { Challenge } from '@shared/contracts/friends'
import { BackToList } from '@/components/exam/BackToList'
import { unsent } from '@/components/exam/unsent'
import { Button } from '@/components/ui/Button'
import { Missing, PageHeader } from '@/components/ui/Page'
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
    return (
      <>
        <BackToList inChallenge />
        <Missing
          title="There is no challenge at this address"
          sub="It may have been cancelled, or it belongs to another account."
          to="/friends?tab=challenges"
          action="Go to Challenges"
        />
      </>
    )
  }
  const paper = findPaper(exams.data, challenge.examId)
  if (!paper) {
    return (
      <>
        <BackToList inChallenge />
        <Missing
          title="This paper isn’t on the site"
          sub={`It may have been taken off since. Ask ${challenge.opponent.name} to pick another one.`}
          to="/friends?tab=challenges"
          action="Go to Challenges"
        />
      </>
    )
  }

  const { title, minutes } = paper.kind === 'mcq' ? paper.exam : paper.round
  const stage = stageOf(challenge, now)
  return (
    <Lobby
      title={title}
      sub={`With ${challenge.opponent.name}, ${minutes} minutes. ${
        Date.parse(challenge.startsAt) > now ? 'Starts' : 'Started'
      } ${dayAndTime(challenge.startsAt, now)}.`}
    >
      {saved && paper.kind === 'mcq' ? (
        <>
          <p>Your answers are saved in this browser but haven’t been sent yet.</p>
          <Button variant="primary" onClick={() => onStart(challenge, paper)}>Send your answers</Button>
        </>
      ) : saved?.problems && !challenge.mine ? (
        <RoundOutcome challenge={challenge} round={saved} />
      ) : (
        <>
          <p className="font-medium">{statusLine(challenge, now)}</p>
          {challenge.mine && <p className="tabular-nums">You: {scoreLine(challenge.examId, challenge.mine)}</p>}
          {challenge.theirs && (
            <p className="tabular-nums">{challenge.opponent.name}: {scoreLine(challenge.examId, challenge.theirs)}</p>
          )}
          {stage === 'upcoming' && <p>The start button appears here when it’s time.</p>}
          {stage === 'ready' && (
            <>
              <p>You both get the same questions. You can submit once, and your score is sent when you finish.</p>
              <Button variant="primary" size="lg" className="mt-2" onClick={() => onStart(challenge, paper)}>Start</Button>
            </>
          )}
        </>
      )}
    </Lobby>
  )
}

function Lobby({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <>
      <BackToList inChallenge />
      <PageHeader title={title} sub={sub} />
      <div className="max-w-xl space-y-3 text-sm">{children}</div>
    </>
  )
}
