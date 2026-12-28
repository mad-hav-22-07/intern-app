import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Person } from '@shared/contracts/common'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { api } from '@/lib/api'
import { keepFocus } from '@/lib/keepFocus'
import { ActionError } from './Status'
import { useAction } from './useApi'

export function RemoveFriend({ friend }: { friend: Person }) {
  const navigate = useNavigate()
  const [asking, setAsking] = useState(false)
  const { busy, error, run } = useAction(async () => {})
  const remove = () =>
    run(friend.id, async () => {
      await api.delete(`/friends/${friend.id}`)
      keepFocus()
      navigate('/friends')
    })

  return (
    <>
      <Button size="sm" variant="ghost" className="-ml-3" onClick={() => setAsking(true)}>Remove friend</Button>
      <Modal
        open={asking}
        onClose={() => setAsking(false)}
        title={`Remove ${friend.name}?`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAsking(false)}>Keep</Button>
            <Button variant="danger" disabled={busy !== null} onClick={remove}>Remove</Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          You’ll leave each other’s friends list and leaderboard, and any unanswered challenges
          between you are cancelled. They aren’t told.
        </p>
        <ActionError message={error} />
      </Modal>
    </>
  )
}
