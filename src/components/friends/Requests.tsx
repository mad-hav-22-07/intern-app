import type { FriendRequest } from '@shared/contracts/friends'
import { Button } from '@/components/ui/Button'
import { Card, CardHead } from '@/components/ui/Card'
import { api } from '@/lib/api'
import { PersonName } from './PersonName'
import { ActionError } from './Status'
import { useAction } from './useApi'

export function Requests({
  title,
  requests,
  canAccept,
  onChange,
}: {
  title: string
  requests: FriendRequest[]
  canAccept?: boolean
  onChange: () => Promise<unknown>
}) {
  const { busy, error, run } = useAction(onChange)
  return (
    <Card>
      <CardHead title={title} />
      <div className="px-5 pb-3 pt-1">
        <ActionError message={error} />
        <ul className="divide-y divide-line">
          {requests.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 py-2.5">
              <PersonName person={r.person} />
              <div className="flex shrink-0 gap-1">
                {canAccept && (
                  <Button
                    size="sm"
                    disabled={busy !== null}
                    aria-label={`Accept ${r.person.name}`}
                    onClick={() => run(r.id, () => api.post(`/friends/requests/${r.id}/accept`))}
                  >
                    Accept
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy !== null}
                  aria-label={canAccept ? `Ignore ${r.person.name}` : `Cancel the request to ${r.person.name}`}
                  onClick={() => run(r.id, () => api.delete(`/friends/requests/${r.id}`))}
                >
                  {canAccept ? 'Ignore' : 'Cancel'}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  )
}
