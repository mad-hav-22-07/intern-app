import { useState, type FormEvent } from 'react'
import type { Person } from '@shared/contracts/common'
import type { ExamPaper } from '@shared/contracts/exams'
import { START_DELAYS, type Challenge, type ChallengeInput } from '@shared/contracts/friends'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { useRole } from '@/context/useRole'
import { ROLES } from '@/data/roles'
import { api } from '@/lib/api'
import { findPaper, ROUNDS } from './papers'
import { ActionError, LoadError, RowSkeletons } from './Status'
import { useApi } from './useApi'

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
  const { role } = useRole()
  const [opponent, setOpponent] = useState(opponentId ?? friends[0].id)
  const { data: exams, error: loadError, reload } = useApi<ExamPaper[]>('/exams')
  const [choice, setChoice] = useState(examId)
  const byRole = ROLES.map(({ id, label }) => ({
    id,
    label,
    exams: (exams ?? []).filter((e) => e.role === id),
    rounds: ROUNDS.filter((r) => r.role === id),
  })).sort((a, b) => Number(b.id === role?.id) - Number(a.id === role?.id))
  const [first] = [...byRole[0].exams, ...byRole[0].rounds]
  const paper = exams && choice && findPaper(exams, choice) ? choice : first?.id
  const [startsInMins, setStartsInMins] = useState<ChallengeInput['startsInMins']>(START_DELAYS[0])
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const send = async (e: FormEvent) => {
    e.preventDefault()
    setSending(true)
    setError(null)
    const input: ChallengeInput = { opponentId: opponent, examId: paper, startsInMins }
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
            <span className="mb-1.5 block text-xs font-medium">Friend</span>
            <Select value={opponent} onChange={(e) => setOpponent(e.target.value)}>
              {friends.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name === f.rollNo ? f.name : `${f.name} (${f.rollNo})`}
                </option>
              ))}
            </Select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium">Paper</span>
            <Select value={paper} onChange={(e) => setChoice(e.target.value)}>
              {byRole.map((r) => (
                <optgroup key={r.id} label={r.label}>
                  {r.exams.map((e) => (
                    <option key={e.id} value={e.id}>{e.title}, {e.minutes} min</option>
                  ))}
                  {r.rounds.map((c) => (
                    <option key={c.id} value={c.id}>{c.title}, coding round, {c.minutes} min</option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium">Starts, once your friend accepts</span>
            <Select
              value={startsInMins}
              onChange={(e) => setStartsInMins(Number(e.target.value) as ChallengeInput['startsInMins'])}
            >
              {START_DELAYS.map((mins) => (
                <option key={mins} value={mins}>{mins ? `In ${mins} min` : 'Now'}</option>
              ))}
            </Select>
          </label>
          <p className="text-xs text-muted">
            Your friend has 24 hours to accept. You can each take the paper once, any time in the 24 hours after it
            starts. You both get the same questions, and scores stay hidden until you’ve both finished.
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
