import { useState, type FormEvent } from 'react'
import type { Person } from '@shared/contracts/common'
import type { ExamPaper } from '@shared/contracts/exams'
import type { Challenge, ChallengeInput } from '@shared/contracts/friends'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { api } from '@/lib/api'
import { findPaper, ROUNDS } from './papers'
import { ActionError, LoadError, RowSkeletons } from './Status'
import { useApi } from './useApi'

const MINUTE = 60_000

/** The value a `datetime-local` field wants: local time, no zone. */
function localValue(ms: number) {
  const t = new Date(ms)
  return new Date(ms - t.getTimezoneOffset() * MINUTE).toISOString().slice(0, 16)
}

export default function ChallengeModal({
  friends,
  opponentId,
  examId,
  onClose,
  onSent,
}: {
  friends: Person[]
  opponentId?: string
  examId?: string
  onClose: () => void
  onSent: () => void
}) {
  const [opponent, setOpponent] = useState(opponentId ?? friends[0].id)
  const { data: exams, error: loadError, reload } = useApi<ExamPaper[]>('/exams')
  const [choice, setChoice] = useState(examId)
  const paper = exams && choice && findPaper(exams, choice) ? choice : (exams?.[0] ?? ROUNDS[0]).id
  // The next quarter hour that leaves a friend at least ten minutes to accept.
  const [start, setStart] = useState(() =>
    localValue(Math.ceil((Date.now() + 10 * MINUTE) / (15 * MINUTE)) * 15 * MINUTE),
  )
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const send = async (e: FormEvent) => {
    e.preventDefault()
    setSending(true)
    setError(null)
    const input: ChallengeInput = {
      opponentId: opponent,
      examId: paper,
      startsAt: new Date(start).toISOString(),
    }
    try {
      await api.post<Challenge>('/friends/challenges', input)
      onSent()
    } catch (e) {
      setError((e as Error).message)
      setSending(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Challenge a friend"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="challenge" disabled={sending || !exams}>
            {sending ? 'Sending' : 'Send challenge'}
          </Button>
        </>
      }
    >
      {exams ? (
        <form id="challenge" onSubmit={send} className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-muted">Friend</span>
            <Select value={opponent} onChange={(e) => setOpponent(e.target.value)}>
              {friends.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name === f.rollNo ? f.name : `${f.name} (${f.rollNo})`}
                </option>
              ))}
            </Select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-muted">Paper</span>
            <Select value={paper} onChange={(e) => setChoice(e.target.value)}>
              <optgroup label="Multiple-choice papers">
                {exams.map((e) => (
                  <option key={e.id} value={e.id}>{e.title}, {e.minutes} min</option>
                ))}
              </optgroup>
              <optgroup label="Coding rounds">
                {ROUNDS.map((r) => (
                  <option key={r.id} value={r.id}>{r.title}, {r.minutes} min</option>
                ))}
              </optgroup>
            </Select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-muted">Start time, within 14 days</span>
            <Input
              type="datetime-local"
              required
              value={start}
              min={localValue(Date.now())}
              onChange={(e) => setStart(e.target.value)}
            />
          </label>
          <p className="text-xs leading-relaxed text-muted">
            The paper opens at the start time, even if your friend accepts sooner. You can each take it once, any time in
            the 24 hours after that. You both get the same questions, and scores stay hidden until you've both finished.
          </p>
          <ActionError message={error} />
        </form>
      ) : loadError ? (
        <LoadError message={loadError} onRetry={reload} />
      ) : (
        <RowSkeletons rows={3} />
      )}
    </Modal>
  )
}
