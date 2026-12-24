import { useState } from 'react'
import type { Person } from '@shared/contracts/common'
import type { Friend } from '@shared/contracts/friends'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Modal } from '@/components/ui/Modal'
import { ROLE_MAP } from '@/data/roles'
import { api } from '@/lib/api'
import { PersonName } from './PersonName'
import { ActionError } from './Status'
import { TD, TH } from './table'
import { useAction } from './useApi'

export function FriendList({
  friends,
  onChallenge,
  onChange,
}: {
  friends: Friend[]
  onChallenge: (friend: Person) => void
  onChange: () => Promise<unknown>
}) {
  const [leaving, setLeaving] = useState<Friend | null>(null)
  const { busy, error, run } = useAction(onChange)
  const remove = (f: Friend) =>
    run(f.id, async () => {
      await api.delete(`/friends/${f.id}`)
      setLeaving(null)
    })

  return (
    <Card>
      <table className="w-full table-fixed">
        <thead className="border-b border-line">
          <tr>
            <th className={TH}>Name</th>
            <th className={`${TH} w-[24%]`}>Preparing for</th>
            <th className={`${TH} w-24 text-right`}>Streak</th>
            <th className="w-44"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {friends.map((f) => (
            <tr key={f.id}>
              <td className={TD}><PersonName person={f} linked /></td>
              <td className={`${TD} text-xs text-muted`}>
                {f.targetRoles.map((r) => ROLE_MAP[r].label).join(', ')}
              </td>
              <td className={`${TD} text-right text-sm tabular-nums`}>
                {f.streak} {f.streak === 1 ? 'day' : 'days'}
              </td>
              <td className={`${TD} whitespace-nowrap pl-0 text-right`}>
                <Button size="sm" aria-label={`Challenge ${f.name}`} onClick={() => onChallenge(f)}>Challenge</Button>
                <Button size="sm" variant="ghost" aria-label={`Remove ${f.name}`} onClick={() => setLeaving(f)}>Remove</Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <Modal
        open={leaving !== null}
        onClose={() => setLeaving(null)}
        title={`Remove ${leaving?.name}?`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setLeaving(null)}>Keep</Button>
            <Button
              variant="danger"
              disabled={busy !== null}
              onClick={() => leaving && remove(leaving)}
            >
              Remove
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          You'll leave each other's friends list and leaderboard, and any unanswered challenges
          between you are cancelled. They aren't told.
        </p>
        <ActionError message={error} />
      </Modal>
    </Card>
  )
}
