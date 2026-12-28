import type { FriendRequest } from '@shared/contracts/friends'
import { Button } from '@/components/ui/Button'
import { SectionTitle } from '@/components/ui/Page'
import { api } from '@/lib/api'
import { focusRow } from '@/lib/keepFocus'
import { PersonName } from './PersonName'
import { Row } from './Row'
import { ActionError } from './Status'
import { useAction } from './useApi'

export function Requests({
  title,
  requests,
  canAccept,
  onChange,
  say,
}: {
  title: string
  requests: FriendRequest[]
  canAccept?: boolean
  onChange: () => Promise<unknown>
  /** Tells a screen reader what was done. The row it was done to is gone by then. */
  say: (text: string) => void
}) {
  const { busy, error, run } = useAction(onChange)
  const press = (button: HTMLElement, id: string, change: () => Promise<unknown>, done: string) => {
    focusRow(button)
    say('')
    void run(id, async () => {
      await change()
      say(done)
    })
  }
  return (
    <section>
      <SectionTitle>{title}</SectionTitle>
      <ActionError message={error} />
      <ul className="divide-y divide-line-soft border-t border-line">
        {requests.map((r) => (
          <Row key={r.id} className="flex flex-wrap items-center gap-x-1 gap-y-2 py-3">
            {/* Accept and Ignore go under the name, which would be cut short beside them. */}
            <div className={canAccept ? 'w-full' : 'min-w-0 flex-1'}>
              <PersonName person={r.person} />
            </div>
            {canAccept && (
              <Button
                size="sm"
                disabled={busy !== null}
                aria-label={`Accept ${r.person.name}`}
                onClick={(e) =>
                  press(e.currentTarget, r.id, () => api.post(`/friends/requests/${r.id}/accept`), `You and ${r.person.name} are friends now.`)
                }
              >
                Accept
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              disabled={busy !== null}
              aria-label={canAccept ? `Ignore ${r.person.name}` : `Cancel the request to ${r.person.name}`}
              onClick={(e) =>
                press(e.currentTarget, r.id, () => api.delete(`/friends/requests/${r.id}`), canAccept ? 'Request ignored.' : 'Request cancelled.')
              }
            >
              {canAccept ? 'Ignore' : 'Cancel'}
            </Button>
          </Row>
        ))}
      </ul>
    </section>
  )
}
