import type { ReactNode } from 'react'
import type { Challenge, ChallengeResult } from '@shared/contracts/friends'
import { useSend } from '@/components/exam/unsent'
import { Button } from '@/components/ui/Button'
import { statusLine } from './challengeState'
import { scoreLine } from './papers'

/** Sends a finished coding round's score. The server marks the other papers itself. */
export function ChallengeOutcome({ challenge, result }: { challenge: Challenge; result: ChallengeResult }) {
  const { reply, error, canRetry, send } = useSend<Challenge>(
    `/friends/challenges/${challenge.id}/result`,
    result,
    challenge.id,
  )
  if (reply) return <ChallengeStanding challenge={reply} />
  return (
    <ChallengeStanding challenge={{ ...challenge, mine: result }} note={error ?? 'Sending your score'}>
      {canRetry && (
        <div className="mt-3 flex items-center gap-3">
          <Button size="sm" onClick={send}>Send again</Button>
          <span className="text-xs text-muted">Your score is saved in this browser until it goes through.</span>
        </div>
      )}
    </ChallengeStanding>
  )
}

/** Both scores as far as they're known, and what happens next. */
export function ChallengeStanding({
  challenge,
  note = statusLine(challenge, Date.now()),
  children,
}: {
  challenge: Challenge
  note?: string
  children?: ReactNode
}) {
  const { opponent, examId, mine, theirs } = challenge
  return (
    <div role="status" className="rounded-xl border border-line bg-surface-2 p-3.5 text-sm">
      <p className="font-medium">Challenge with {opponent.name}</p>
      {mine && <p className="mt-1 tabular-nums">You: {scoreLine(examId, mine)}</p>}
      {theirs && <p className="tabular-nums">{opponent.name}: {scoreLine(examId, theirs)}</p>}
      <p className="mt-1 text-xs text-muted">{note}</p>
      {children}
    </div>
  )
}
