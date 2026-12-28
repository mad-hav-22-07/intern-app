import { useEffect, useState } from 'react'
import type { PersonResult } from '@shared/contracts/friends'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { api } from '@/lib/api'
import { cn } from '@/lib/cn'
import { focusRow } from '@/lib/keepFocus'
import { PersonName } from './PersonName'
import { Row } from './Row'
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
  const [asked, setAsked] = useState('')

  const ask = (button: HTMLElement, p: PersonResult) => {
    focusRow(button)
    void add.run(p.id, async () => {
      await api.post('/friends/requests', { userId: p.id })
      setAsked(p.relation === 'none' ? `Request sent to ${p.name}.` : `You and ${p.name} are friends now.`)
    })
  }
  const found = people.data?.length
  const news = ready && isCurrent && found ? `${found} ${found === 1 ? 'student' : 'students'} found.` : ''

  return (
    <div className="space-y-3">
      <Input
        aria-label="Find a student by name or roll number"
        placeholder="Name or roll number"
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setAsked('')
        }}
        maxLength={60}
        autoFocus={autoFocus}
      />
      <p role="status" className="sr-only">{asked || news}</p>
      {!ready ? (
        <p className="text-xs text-muted">Type at least three characters.</p>
      ) : people.error ? (
        <LoadError message={people.error} onRetry={people.reload} />
      ) : !people.data ? (
        <RowSkeletons rows={2} />
      ) : !people.data.length && isCurrent ? (
        <p role="status" className="text-sm text-muted">
          Nobody found for “{query}”. A student shows up here after signing in for the first time.
        </p>
      ) : (
        <>
          <ActionError message={add.error} />
          <ul className={cn('divide-y divide-line-soft', !isCurrent && 'opacity-50')}>
            {people.data.map((p) => (
              <Row key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                <PersonName person={p} />
                {p.relation === 'none' || p.relation === 'incoming' ? (
                  <Button
                    size="sm"
                    disabled={add.busy !== null}
                    aria-label={`${p.relation === 'none' ? 'Add' : 'Accept'} ${p.name}`}
                    onClick={(e) => ask(e.currentTarget, p)}
                  >
                    {p.relation === 'none' ? 'Add' : 'Accept'}
                  </Button>
                ) : (
                  <span className="shrink-0 text-xs text-muted">
                    {p.relation === 'friend' ? 'Friends' : 'Request sent'}
                  </span>
                )}
              </Row>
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
