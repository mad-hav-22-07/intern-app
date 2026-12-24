import { useCallback, useEffect, useState } from 'react'
import type { Challenge, ChallengeResult } from '@shared/contracts/friends'
import { Button } from '@/components/ui/Button'
import { useApp } from '@/context/AppContext'
import { ApiError, api } from '@/lib/api'
import { statusLine } from './challengeState'
import { scoreLine } from './papers'
import { forgetResult, keepResult } from './unsentResult'

/** Sends a finished paper's score, and keeps it in the browser until the server has it. */
export function ChallengeOutcome({ challenge, result }: { challenge: Challenge; result: ChallengeResult }) {
  const { rollNo } = useApp().profile
  const [mine] = useState(result)
  const [sent, setSent] = useState<Challenge | null>(null)
  const [error, setError] = useState<ApiError | null>(null)

  const send = useCallback(async () => {
    setError(null)
    try {
      setSent(await api.post<Challenge>(`/friends/challenges/${challenge.id}/result`, mine))
      forgetResult(rollNo, challenge.id)
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      setError(e)
      if (isFinal(e)) forgetResult(rollNo, challenge.id)
    }
  }, [challenge.id, mine, rollNo])

  useEffect(() => {
    keepResult(rollNo, challenge.id, mine)
    void send()
  }, [send, rollNo, challenge.id, mine])

  return (
    <div role="status" className="rounded-xl border border-line bg-surface-2 p-3.5 text-sm">
      <p className="font-medium">Challenge with {challenge.opponent.name}</p>
      <p className="mt-1 tabular-nums">You: {scoreLine(challenge.examId, mine)}</p>
      {sent?.theirs && (
        <p className="tabular-nums">{challenge.opponent.name}: {scoreLine(challenge.examId, sent.theirs)}</p>
      )}
      <p className="mt-1 text-xs text-muted">
        {error ? error.message : sent ? statusLine(sent, Date.now()) : 'Sending your score'}
      </p>
      {error && !isFinal(error) && (
        <div className="mt-3 flex items-center gap-3">
          <Button size="sm" onClick={send}>Send again</Button>
          <span className="text-xs text-muted">Your score is saved in this browser until it goes through.</span>
        </div>
      )}
    </div>
  )
}

/** The challenge has closed, or a score is already in. Trying again can't change that. */
const isFinal = (e: ApiError) => e.status === 404 || e.status === 409
