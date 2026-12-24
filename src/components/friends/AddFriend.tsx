import { useEffect, useState } from 'react'
import type { PersonResult } from '@shared/contracts/friends'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { api } from '@/lib/api'
import { cn } from '@/lib/cn'
import { PersonName } from './PersonName'
import { ActionError, LoadError, RowSkeletons } from './Status'
import { useAction, useApi } from './useApi'

export function AddFriend({ onChange, autoFocus }: { onChange: () => Promise<unknown>; autoFocus?: boolean }) {
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 300)
    return () => clearTimeout(timer)
  }, [text])

  const ready = text.trim().length >= 3
  const people = useApi<PersonResult[]>(
    query.length >= 3 ? `/friends/people?q=${encodeURIComponent(query)}` : null,
  )
  const add = useAction(() => Promise.all([onChange(), people.reload()]))
  const isCurrent = !people.stale && query === text.trim()

  return (
    <div className="space-y-3">
      <Input
        aria-label="Find a student by name or roll number"
        placeholder="Name or roll number"
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={60}
        autoFocus={autoFocus}
      />
      {!ready ? (
        <p className="text-xs text-muted">Type at least three characters.</p>
      ) : people.error ? (
        <LoadError message={people.error} onRetry={people.reload} />
      ) : !people.data ? (
        <RowSkeletons rows={2} />
      ) : !people.data.length && isCurrent ? (
        <p className="text-sm text-muted">
          Nobody found for “{query}”. A student shows up here after signing in for the first time.
        </p>
      ) : (
        <>
          <ActionError message={add.error} />
          <ul className={cn('divide-y divide-line-soft', !isCurrent && 'opacity-50')}>
            {people.data.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                <PersonName person={p} />
                {p.relation === 'none' || p.relation === 'incoming' ? (
                  <Button
                    size="sm"
                    disabled={add.busy !== null}
                    aria-label={`${p.relation === 'none' ? 'Add' : 'Accept'} ${p.name}`}
                    onClick={() => add.run(p.id, () => api.post('/friends/requests', { userId: p.id }))}
                  >
                    {p.relation === 'none' ? 'Add' : 'Accept'}
                  </Button>
                ) : (
                  <span className="shrink-0 text-xs text-muted">
                    {p.relation === 'friend' ? 'Friends' : 'Request sent'}
                  </span>
                )}
              </li>
            ))}
          </ul>
          {people.data.length === 20 && (
            <p className="text-xs text-muted">Showing the first 20. Type more to narrow it down.</p>
          )}
        </>
      )}
    </div>
  )
}
