import type { ReactNode } from 'react'
import type { RoundSubmission, SavedRound } from '@shared/contracts/attempts'
import type { Challenge, ChallengeResult } from '@shared/contracts/friends'
import { SavedNote } from '@/components/exam/SavedNote'
import { forgetRound } from '@/components/exam/endedRounds'
import { forgetUnsent, useSend } from '@/components/exam/unsent'
import { Button } from '@/components/ui/Button'
import { useApp } from '@/context/AppContext'
import { useChallenges } from '@/context/ChallengesContext'
import { statusLine } from './challengeState'
import { scoreLine } from './papers'

/** Sends a finished coding round to be saved, with its score if it was a challenge. */
export function RoundOutcome({
  round,
  challenge,
  onSaveAlone,
}: {
  round: RoundSubmission
  challenge?: Challenge
  /** For a challenge that no longer takes the score, so that the code isn't lost with it. */
  onSaveAlone?: () => void
}) {
  const { rollNo } = useApp().profile
  const { refresh } = useChallenges()
  const { reply, error, canRetry, send } = useSend<SavedRound>('/attempts', round, (refused) => {
    if (!refused || !challenge) forgetRound(rollNo, round.id)
    if (challenge) void refresh()
  })
  const again = canRetry && (
    <div className="mt-3 flex items-center gap-3">
      <Button size="sm" onClick={send}>Send again</Button>
      <span className="text-xs text-muted">Your code and score are saved in this browser until they go through.</span>
    </div>
  )

  if (!challenge) {
    return (
      <div role="status" className="text-sm">
        {reply ? (
          <SavedNote role={round.role} />
        ) : (
          <p>{error ?? 'Saving this round'}</p>
        )}
        {again}
      </div>
    )
  }
  if (reply?.challenge) {
    return (
      <div className="space-y-3">
        <ChallengeStanding challenge={reply.challenge} />
        <SavedNote role={round.role} />
      </div>
    )
  }
  const sum = (key: 'passed' | 'total') => round.problems.reduce((n, p) => n + p[key], 0)
  const mine = { score: sum('passed'), total: sum('total'), durationSecs: round.durationSecs }
  return (
    <ChallengeStanding challenge={{ ...challenge, mine }} note={error ?? 'Sending your score'}>
      {again}
      {error && !canRetry && (
        <Button size="sm" className="mt-3" onClick={onSaveAlone}>Save it without the challenge</Button>
      )}
    </ChallengeStanding>
  )
}

/** Sends a coding round's score that the release before left in this browser. Goes with its route. */
export function OldScore({ challenge, result }: { challenge: Challenge; result: ChallengeResult }) {
  const { rollNo } = useApp().profile
  const { refresh } = useChallenges()
  const { reply, error, canRetry, send } = useSend<Challenge>(`/friends/challenges/${challenge.id}/result`, result, () => {
    forgetUnsent(rollNo, challenge.id)
    void refresh()
  })
  if (reply) return <ChallengeStanding challenge={reply} />
  return (
    <ChallengeStanding challenge={{ ...challenge, mine: result }} note={error ?? 'Sending your score'}>
      {canRetry && <Button size="sm" className="mt-3" onClick={send}>Send again</Button>}
    </ChallengeStanding>
  )
}

/** Both scores as far as they're known, and what happens next. Fills in the friend's when they finish. */
export function ChallengeStanding({
  challenge: sent,
  note,
  children,
}: {
  challenge: Challenge
  note?: string
  children?: ReactNode
}) {
  const { challenges, offset } = useChallenges()
  const challenge = challenges?.find((c) => c.id === sent.id && c.mine) ?? sent
  const { opponent, examId, mine, theirs } = challenge
  return (
    <div role="status" className="rounded-xl border border-line bg-surface-2 p-3.5 text-sm">
      <p className="font-medium">Challenge with {opponent.name}</p>
      {mine && <p className="mt-1 tabular-nums">You: {scoreLine(examId, mine)}</p>}
      {theirs && <p className="tabular-nums">{opponent.name}: {scoreLine(examId, theirs)}</p>}
      <p className="mt-1 text-xs text-muted">{note ?? statusLine(challenge, Date.now() + offset)}</p>
      {children}
    </div>
  )
}
