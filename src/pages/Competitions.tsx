import { CalendarDays, ChevronLeft, ChevronRight, Download, RefreshCw, X } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Select } from '@/components/ui/Field'
import { EmptyState, PageHeader, Skeleton } from '@/components/ui/Page'
import { Tabs } from '@/components/ui/Tabs'
import { useApp } from '@/context/AppContext'
import { dayKey, daysUntil, istDate, istTime, relativeLabel, type Competition } from '@/data/competitions'
import { ROLES, ROLE_MAP } from '@/data/roles'
import { useContests } from '@/hooks/useContests'
import { downloadIcs, googleCalendarUrl } from '@/lib/calendar'
import { cn } from '@/lib/cn'

function duration(mins: number) {
  const hours = Math.floor(mins / 60)
  return [hours && `${hours}\u00a0h`, mins % 60 && `${mins % 60}\u00a0min`].filter(Boolean).join('\u00a0')
}

function Row({ c, added, onToggle }: { c: Competition; added: boolean; onToggle: () => void }) {
  const running = Date.parse(c.startsAt) < Date.now()
  return (
    <tr className="border-t border-line align-top">
      <td className="py-2.5 pl-4 pr-3">
        <p className="text-[13px] font-medium tabular-nums">
          {istDate(c.startsAt)}, {istTime(c.startsAt)}
        </p>
        <p className={cn('mt-0.5 text-xs', daysUntil(c.startsAt) <= 2 ? 'text-warn' : 'text-muted')}>
          {running ? 'Running now' : `${c.timeLabel} ${relativeLabel(c.startsAt).toLowerCase()}`}
        </p>
      </td>
      <td className="py-2.5 pr-3">
        <p className="break-words text-[13px] font-medium">
          <a href={c.url} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:text-accent hover:underline">
            {c.title}
          </a>
          {c.projected && <span className="ml-2 text-xs font-normal text-muted">Expected, not announced yet</span>}
        </p>
        <p className="mt-0.5 text-xs text-muted">
          {c.org === c.source ? c.org : `${c.org}, on ${c.source}`} · {c.roles.map((r) => ROLE_MAP[r].label).join(', ')}
        </p>
      </td>
      <td className="py-2.5 pr-3 text-[13px]">
        {c.prize && <p className="mb-0.5">{c.prize}</p>}
        <p className="text-xs leading-5 text-muted">
          {[c.team, c.durationMins && duration(c.durationMins)].filter(Boolean).join(', ')}
        </p>
      </td>
      <td className="py-2.5 pr-4 text-right align-middle">
        <Button
          size="sm"
          aria-pressed={added}
          aria-label={added ? `Remove ${c.title} from my calendar` : `Add ${c.title} to my calendar`}
          className={cn('w-20', added && 'border-accent/40! bg-accent-soft! text-accent!')}
          onClick={onToggle}
        >
          {added ? 'Added' : 'Add'}
        </Button>
      </td>
    </tr>
  )
}

function Month({
  open,
  mine,
  selected,
  onSelect,
}: {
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
        <h2 className="text-sm font-semibold">
          {first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}
        </h2>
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
          <span key={d} className="pb-1 text-[11px] text-muted">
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
                added ? 'bg-accent-soft font-semibold text-accent' : count ? 'hover:bg-surface-2' : 'text-muted/60',
                day === today && 'underline underline-offset-4',
                selected === day && 'ring-2 ring-accent',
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
      <p className="mt-3 text-xs text-muted">Green days are on your calendar. A dot means something is open that day.</p>
    </div>
  )
}

function MyCalendar({ mine, empty, onRemove }: { mine: Competition[]; empty: string; onRemove: (id: string) => void }) {
  return (
    <div className="border-t border-line pt-4">
      <h2 className="text-sm font-semibold">My calendar</h2>
      {mine.length ? (
        <>
          <ul className="mt-2 max-h-72 divide-y divide-line overflow-y-auto scroll-thin">
            {mine.map((c) => (
              <li key={c.id} className="flex items-start gap-1 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px]" title={c.title}>
                    {c.title}
                  </p>
                  <p className="text-xs text-muted">
                    {istDate(c.startsAt)}, {istTime(c.startsAt)}
                  </p>
                </div>
                <a
                  href={googleCalendarUrl(c)}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Add to Google Calendar"
                  aria-label={`Add ${c.title} to Google Calendar`}
                  className="grid size-7 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"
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
          <Button size="sm" className="mt-3 w-full" onClick={() => downloadIcs(mine)}>
            <Download className="size-3.5" /> Download .ics
          </Button>
          <p className="mt-2 text-xs text-muted">
            Opens in Apple Calendar and Outlook, with reminders a day and an hour before.
          </p>
        </>
      ) : (
        <p className="mt-1 text-xs text-muted">{empty}</p>
      )}
    </div>
  )
}

export default function Competitions() {
  const { profile, registered, toggleRegistered } = useApp()
  const { all, feeds, error, loading, refresh } = useContests()

  const [view, setView] = useState<'open' | 'mine'>('open')
  const [role, setRole] = useState(profile.targetRoles.length ? 'mine' : '')
  const [tag, setTag] = useState('')
  const [source, setSource] = useState('')
  const [day, setDay] = useState<string | null>(null)

  const tags = [...new Set(all.map((c) => c.tag))].sort()
  const sources = [...new Set(all.map((c) => c.source))].sort()
  const mine = useMemo(() => all.filter((c) => registered.includes(c.id)), [all, registered])
  const matching = useMemo(() => {
    const roles: string[] = role === 'mine' ? profile.targetRoles : [role]
    return (view === 'mine' ? mine : all).filter(
      (c) =>
        (!role || c.roles.some((r) => roles.includes(r))) &&
        (!tag || c.tag === tag) &&
        (!source || c.source === source),
    )
  }, [view, mine, all, role, tag, source, profile.targetRoles])
  const list = day ? matching.filter((c) => dayKey(c.startsAt) === day) : matching

  const failed = feeds.filter((f) => f.status === 'error').map((f) => f.label)
  const problem = [error && `Our listings didn’t load. ${error}`, failed.length > 0 && `${failed.join(' and ')} contests didn’t load.`]
    .filter(Boolean)
    .join(' ')

  // Saved ids we can't show yet, because the list they belong to hasn't arrived.
  const waiting = registered.length > mine.length && (loading || Boolean(problem))
  const unavailable = !list.length && (!all.length || (view === 'mine' && waiting))

  const showAll = () => {
    setView('open')
    setRole('')
    setTag('')
    setSource('')
    setDay(null)
  }

  let body: ReactNode
  if (list.length) {
    body = (
      <Card className="overflow-hidden">
        <table className="w-full table-fixed text-left">
          <thead className="bg-surface-2 text-xs text-muted">
            <tr>
              <th className="w-52 py-2 pl-4 pr-3 font-medium">Date</th>
              <th className="py-2 pr-3 font-medium">Competition</th>
              <th className="w-32 py-2 pr-3 font-medium">Prize and team</th>
              <th className="w-24 py-2 pr-4">
                <span className="sr-only">My calendar</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.map((c) => (
              <Row key={c.id} c={c} added={registered.includes(c.id)} onToggle={() => toggleRegistered(c.id)} />
            ))}
          </tbody>
        </table>
      </Card>
    )
  } else if (loading) {
    body = (
      <div className="space-y-2" aria-busy="true">
        {Array.from({ length: 7 }, (_, i) => (
          <Skeleton key={i} className="h-16" />
        ))}
      </div>
    )
  } else if (view === 'mine' && !mine.length && !waiting) {
    body = (
      <EmptyState
        title="Nothing on your calendar yet"
        sub="Add a competition and its date shows up here and on the month view."
        action={<Button onClick={showAll}>See what’s open</Button>}
      />
    )
  } else if (unavailable) {
    body = (
      <EmptyState
        title={problem ? 'These competitions didn’t load' : 'Nothing is open right now'}
        sub={problem || 'New listings appear here as soon as an admin adds them.'}
        action={<Button onClick={refresh}>Try again</Button>}
      />
    )
  } else {
    body = (
      <EmptyState
        title={problem ? 'Nothing that loaded matches these filters' : 'No competition matches these filters'}
        action={<Button onClick={showAll}>Show all {all.length}</Button>}
      />
    )
  }

  return (
    <>
      <PageHeader
        title="Competitions"
        sub="Contests, hackathons and case competitions you can still enter. Times are in IST."
        actions={
          <Button onClick={refresh} disabled={loading}>
            <RefreshCw className={cn('size-4', loading && 'animate-spin')} /> Refresh
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Tabs
          label="Which competitions"
          value={view}
          onChange={setView}
          items={[
            { value: 'open', label: 'Open' },
            { value: 'mine', label: 'My calendar', count: waiting ? undefined : mine.length },
          ]}
        />
        <div className="w-40">
          <Select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value)}>
            {profile.targetRoles.length > 0 && <option value="mine">My roles</option>}
            <option value="">All roles</option>
            {ROLES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-36">
          <Select aria-label="Type" value={tag} onChange={(e) => setTag(e.target.value)}>
            <option value="">All types</option>
            {tags.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
        </div>
        <div className="w-40">
          <Select aria-label="Source" value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">All sources</option>
            {sources.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </div>
        {day && (
          <Button size="sm" variant="ghost" onClick={() => setDay(null)}>
            {istDate(`${day}T12:00:00+05:30`)} only <X className="size-3.5" />
          </Button>
        )}
        <p className="ml-auto text-xs text-muted" aria-live="polite">
          {loading && all.length ? 'Loading the rest…' : list.length > 0 && `${list.length} shown`}
        </p>
      </div>

      {problem && !unavailable && (
        <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-warn/25 px-4 py-2.5 text-xs text-warn">
          {problem}
          <Button size="sm" onClick={refresh} disabled={loading}>
            Try again
          </Button>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        {body}
        <Card className="space-y-4 p-4 lg:sticky lg:top-20">
          <Month open={all} mine={mine} selected={day} onSelect={setDay} />
          <MyCalendar
            mine={mine}
            empty={
              waiting
                ? 'Your saved dates show up once the listings load.'
                : 'Press Add next to a competition to keep its date here.'
            }
            onRemove={toggleRegistered}
          />
        </Card>
      </div>
    </>
  )
}
