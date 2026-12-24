import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { RoundSubmission, SavedRound } from '@shared/contracts/attempts'
import type { Challenge } from '@shared/contracts/friends'
import { useSend } from '@/components/exam/unsent'
import { Button } from '@/components/ui/Button'
import { statusLine } from './challengeState'
import { scoreLine } from './papers'

/** Sends a finished coding round to be saved, with its score if it was a challenge. */
export function RoundOutcome({ round, challenge }: { round: RoundSubmission; challenge?: Challenge }) {
  const { reply, error, canRetry, send } = useSend<SavedRound>('/attempts', round, challenge?.id ?? round.paperId)
  const again = canRetry && (
    <div className="mt-3 flex items-center gap-3">
      <Button size="sm" onClick={send}>Send again</Button>
      <span className="text-xs text-muted">Your code and score are saved in this browser until they go through.</span>
    </div>
  )

  if (!challenge) {
    return (
      <div role="status" className="text-sm text-muted">
        {reply ? (
          <p>
            Saved.{' '}
            <Link to={`/attempts/${round.id}`} className="font-medium text-accent hover:underline">
              Open it in My attempts
            </Link>
          </p>
        ) : (
          <p>{error ?? 'Saving this round'}</p>
        )}
        {again}
      </div>
    )
  }
  if (reply?.challenge) return <ChallengeStanding challenge={reply.challenge} />
  const sum = (key: 'passed' | 'total') => round.problems.reduce((n, p) => n + p[key], 0)
  const mine = { score: sum('passed'), total: sum('total'), durationSecs: round.durationSecs }
  return (
    <ChallengeStanding challenge={{ ...challenge, mine }} note={error ?? 'Sending your score'}>
      {again}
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
