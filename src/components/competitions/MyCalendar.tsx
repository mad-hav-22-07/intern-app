import { CalendarDays, ChevronLeft, ChevronRight, Download, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { SectionTitle } from '@/components/ui/Page'
import { dayKey, istDate, istTime, type Competition } from '@/data/competitions'
import { downloadIcs, googleCalendarUrl } from '@/lib/calendar'
import { cn } from '@/lib/cn'

function Month({
  open,
  mine,
  selected,
  onSelect,
}: {
  /** What the list beside it holds. */
  open: Competition[]
  mine: Competition[]
  selected: string | null
  onSelect: (day: string | null) => void
}) {
  const today = dayKey(new Date())
  const [offset, setOffset] = useState(0)
  const [year, month] = today.split('-').map(Number)
  const first = new Date(Date.UTC(year, month - 1 + offset, 1))
  const length = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  const blanks = (first.getUTCDay() + 6) % 7
  const openDays = open.map((c) => dayKey(c.startsAt))
  const myDays = mine.map((c) => dayKey(c.startsAt))
  const step = 'grid size-7 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink disabled:opacity-40'

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-xs font-medium">
          {first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}
        </h3>
        <div className="flex">
          <button className={step} aria-label="Previous month" disabled={offset === 0} onClick={() => setOffset(offset - 1)}>
            <ChevronLeft className="size-4" />
          </button>
          <button className={step} aria-label="Next month" onClick={() => setOffset(offset + 1)}>
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs">
        {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => (
          <span key={d} className="pb-1 text-2xs text-muted">
            {d}
          </span>
        ))}
        {Array.from({ length: blanks }, (_, i) => (
          <span key={`blank-${i}`} />
        ))}
        {Array.from({ length }, (_, i) => {
          const day = `${first.toISOString().slice(0, 8)}${String(i + 1).padStart(2, '0')}`
          const added = myDays.filter((d) => d === day).length
          const count = openDays.filter((d) => d === day).length
          return (
            <button
              key={day}
              disabled={!count}
              aria-pressed={selected === day}
              aria-label={`${i + 1}, ${count} open, ${added} on your calendar`}
              onClick={() => onSelect(selected === day ? null : day)}
              className={cn(
                'relative h-9 rounded-lg tabular-nums',
                added ? 'bg-accent-soft font-semibold' : count ? 'hover:bg-surface-2' : 'text-muted/60',
                day === today && 'underline underline-offset-4',
                selected === day && 'ring-2 ring-mark',
              )}
            >
              {i + 1}
              {count > 0 && !added && (
                <span className="absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-muted/60" />
              )}
            </button>
          )
        })}
      </div>
      <p className="mt-3 text-xs text-muted">Filled days are on your calendar. A dot is a date in the list. Pick a day to see only that one.</p>
    </div>
  )
}

function Saved({ mine, waiting, onRemove }: { mine: Competition[]; waiting: boolean; onRemove: (id: string) => void }) {
  if (!mine.length) {
    return (
      <p className="border-t border-line pt-4 text-xs text-muted">
        {waiting ? 'Your saved dates show up once the listings load.' : 'Press Add next to a competition to keep its date here.'}
      </p>
    )
  }
  return (
    <div>
      <ul className="divide-y divide-line-soft border-t border-line">
        {mine.map((c) => (
          <li key={c.id} className="flex items-start gap-1 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 wrap-anywhere text-sm font-medium">{c.title}</p>
              <p className="text-xs tabular-nums text-muted">
                {istDate(c.startsAt)}, {istTime(c.startsAt)}
              </p>
              <a href={googleCalendarUrl(c)} target="_blank" rel="noopener noreferrer" className="link tap text-xs lg:hidden">
                Add to Google Calendar
              </a>
            </div>
            <a
              href={googleCalendarUrl(c)}
              target="_blank"
              rel="noopener noreferrer"
              title="Add to Google Calendar"
              aria-label={`Add ${c.title} to Google Calendar`}
              className="grid size-7 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink max-lg:hidden"
            >
              <CalendarDays className="size-4" />
            </a>
            <button
              onClick={() => onRemove(c.id)}
              title="Remove"
              aria-label={`Remove ${c.title} from my calendar`}
              className="grid size-7 shrink-0 place-items-center rounded-lg text-muted hover:bg-danger/10 hover:text-danger"
            >
              <X className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      {waiting && <p className="mt-2 text-xs text-muted">The rest show up once the listings load.</p>}
      <Button size="sm" className="mt-3 w-full" onClick={() => downloadIcs(mine)}>
        <Download className="size-3.5" /> Download .ics
      </Button>
      <p className="mt-2 text-xs text-muted">
        Opens in Apple Calendar and Outlook, with reminders a day and an hour before.
      </p>
    </div>
  )
}

/** The month, and what the student has saved in it. Stays in view beside the list, or takes its place on a phone. */
export function MyCalendar({
  open,
  mine,
  waiting,
  day,
  onDay,
  onRemove,
}: {
  open: Competition[]
  mine: Competition[]
  /** Some saved dates can't be shown yet. */
  waiting: boolean
  day: string | null
  onDay: (day: string | null) => void
  onRemove: (id: string) => void
}) {
  return (
    <section
      aria-label="My calendar"
      className="scroll-thin space-y-5 lg:sticky lg:p-0.5 lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto"
    >
      {/* A phone has this in the tab. */}
      <div className="mb-3 max-lg:hidden">
        <SectionTitle right={mine.length > 0 && !waiting && <p className="text-xs tabular-nums text-muted">{mine.length} saved</p>}>
          My calendar
        </SectionTitle>
      </div>
      <Month open={open} mine={mine} selected={day} onSelect={onDay} />
      <Saved mine={mine} waiting={waiting} onRemove={onRemove} />
    </section>
  )
}
