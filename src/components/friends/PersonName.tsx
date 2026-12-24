import { Link, useLocation } from 'react-router-dom'
import type { Person } from '@shared/contracts/common'

/** `linked` opens their page, which only friends can see. */
export function PersonName({ person, note, linked }: { person: Person; note?: string; linked?: boolean }) {
  const { search } = useLocation()
  // Until someone edits their profile, their name is their roll number.
  const detail = [person.name !== person.rollNo && person.rollNo, person.branch].filter(Boolean).join(' · ')
  return (
    <div className="min-w-0">
      <p className="flex gap-1 text-sm font-medium">
        {linked ? (
          <Link
            to={`/friends/${person.id}`}
            state={{ list: search }}
            title={person.name}
            className="truncate underline-offset-2 hover:text-accent hover:underline"
          >
            {person.name}
          </Link>
        ) : (
          <span className="truncate" title={person.name}>{person.name}</span>
        )}
        {note && <span className="shrink-0 font-normal text-muted">{note}</span>}
      </p>
      {detail && <p className="truncate text-xs text-muted" title={detail}>{detail}</p>}
    </div>
  )
}
