import type { FriendRequest } from '@shared/contracts/friends'
import { Button } from '@/components/ui/Button'
import { SectionTitle } from '@/components/ui/Page'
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
    <section>
      <SectionTitle>{title}</SectionTitle>
      <ActionError message={error} />
      <ul className="divide-y divide-line-soft border-t border-line">
        {requests.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-x-1 gap-y-2 py-3">
            {/* Accept and Ignore go under the name, which would be cut short beside them. */}
            <div className={canAccept ? 'w-full' : 'min-w-0 flex-1'}>
              <PersonName person={r.person} />
            </div>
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
          </li>
        ))}
      </ul>
    </section>
  )
}
