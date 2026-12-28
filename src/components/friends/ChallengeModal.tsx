import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Person } from '@shared/contracts/common'
import type { ExamPaper } from '@shared/contracts/exams'
import { START_DELAYS, type Challenge, type ChallengeInput } from '@shared/contracts/friends'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { useChallenges } from '@/context/ChallengesContext'
import { useRole } from '@/context/useRole'
import { ROLES } from '@/data/roles'
import { useLeaving } from '@/hooks/useLeaving'
import { api } from '@/lib/api'
import { keepFocus } from '@/lib/keepFocus'
import { findPaper, ROUNDS } from './papers'
import { ActionError, LoadError, RowSkeletons } from './Status'
import { useApi } from './useApi'

/** Once sent, it opens the challenge's start page. */
export default function ChallengeModal({
  friends,
  opponentId,
  examId,
  onClose,
}: {
  friends: Person[]
  opponentId?: string
  /** The paper picked on Mock exams. */
  examId?: string
  onClose: () => void
}) {
  const { role } = useRole()
  const { refresh } = useChallenges()
  const navigate = useNavigate()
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
  const leaving = useLeaving()
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const send = async (e: FormEvent) => {
    e.preventDefault()
    setSending(true)
    setError(null)
    const input: ChallengeInput = { opponentId: opponent, examId: paper, startsInMins }
    try {
      const { id } = await api.post<Challenge>('/friends/challenges', input, leaving.current.signal)
      void refresh()
      keepFocus()
      // Going back leads to Mock exams, and not to this form again.
      await navigate(`/mock-exam?challenge=${id}`, { replace: examId !== undefined })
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
          <fieldset>
            <legend className="mb-1.5 text-xs font-medium">Starts</legend>
            <div className="grid grid-cols-4 gap-2 max-sm:grid-cols-2">
              {START_DELAYS.map((mins) => (
                <label
                  key={mins}
                  className="grid h-10 cursor-pointer max-lg:h-11 place-items-center rounded-xl border border-line text-sm transition-colors duration-150 hover:border-control has-checked:border-mark has-checked:bg-mark-soft has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-mark"
                >
                  <input
                    type="radio"
                    name="starts"
                    className="sr-only"
                    checked={startsInMins === mins}
                    onChange={() => setStartsInMins(mins)}
                  />
                  {mins ? `In ${mins} min` : 'Now'}
                </label>
              ))}
            </div>
          </fieldset>
          <p aria-live="polite" className="wrap-anywhere text-sm text-muted">
            Starts {startsInMins ? `${startsInMins} min after` : 'when'} {friends.find((f) => f.id === opponent)?.name}{' '}
            accepts. You then each have 24 hours to take it.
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
