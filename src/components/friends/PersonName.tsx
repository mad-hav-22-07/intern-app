import type { Person } from '@shared/contracts/common'

export function PersonName({ person, note }: { person: Person; note?: string }) {
  // Until someone edits their profile, their name is their roll number.
  const detail = [person.name !== person.rollNo && person.rollNo, person.branch].filter(Boolean).join(' · ')
  return (
    <div className="min-w-0">
      <p className="truncate text-sm font-medium" title={person.name}>
        {person.name}
        {note && <span className="font-normal text-muted"> {note}</span>}
      </p>
      {detail && <p className="truncate text-xs text-muted" title={detail}>{detail}</p>}
    </div>
  )
}
