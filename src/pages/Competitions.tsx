import { X } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { MyCalendar } from '@/components/competitions/MyCalendar'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { RoleSelect } from '@/components/study/RoleSelect'
import { Button } from '@/components/ui/Button'
import { SearchField, Select } from '@/components/ui/Field'
import { EmptyState, FilterBar, PageHeader } from '@/components/ui/Page'
import { RowGroup } from '@/components/ui/RowGroup'
import { Tabs } from '@/components/ui/Tabs'
import { useApp } from '@/context/AppContext'
import { dayKey, daysUntil, istDate, istTime, relativeLabel, weekLabel, type Competition } from '@/data/competitions'
import { ROLE_MAP } from '@/data/roles'
import { useContests } from '@/hooks/useContests'
import { useFilterParams } from '@/hooks/useFilterParams'
import { useShownRole } from '@/hooks/useShownRole'
import { useWide } from '@/hooks/useWide'
import { cn } from '@/lib/cn'

function duration(mins: number) {
  const hours = Math.floor(mins / 60)
  return [hours && `${hours}\u00a0h`, mins % 60 && `${mins % 60}\u00a0min`].filter(Boolean).join('\u00a0')
}

function Row({
  c,
  showRoles,
  added,
  onToggle,
}: {
  c: Competition
  showRoles: boolean
  added: boolean
  onToggle: () => void
}) {
  const running = Date.parse(c.startsAt) < Date.now()
  const soon = daysUntil(c.startsAt) <= 2
  const facts = [
    c.org === c.source ? c.org : `${c.org}, on ${c.source}`,
    c.team,
    c.durationMins && duration(c.durationMins),
    showRoles && c.roles.map((r) => ROLE_MAP[r].label).join(', '),
  ]
  return (
    <li className="flex items-start gap-6 py-3 max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-x-4 max-sm:gap-y-1.5">
      <div className="w-40 shrink-0 text-xs tabular-nums max-sm:w-auto">
        <p className="text-sm">{istDate(c.startsAt)}, {istTime(c.startsAt)}</p>
        <p className={cn('mt-0.5', soon ? 'font-medium text-warn' : 'text-muted')}>
          {running ? 'Running now' : soon ? `${c.timeLabel} ${relativeLabel(c.startsAt).toLowerCase().replaceAll(' ', '\u00a0')}` : c.timeLabel}
        </p>
      </div>
      <div className="min-w-0 flex-1 wrap-anywhere">
        <p className="text-sm">
          <a href={c.url} target="_blank" rel="noopener noreferrer" className="tap font-medium hover:underline">
            {c.title}
          </a>
          {c.projected && <span className="ml-2 inline-block text-xs text-muted max-sm:ml-0 max-sm:block">Expected date</span>}
        </p>
        <p className="mt-0.5 text-xs text-muted">{facts.filter(Boolean).join(' · ')}</p>
        {c.prize && <p className="mt-0.5 text-xs">Prize: {c.prize}</p>}
      </div>
      <Button
        size="sm"
        aria-pressed={added}
        aria-label={added ? `Remove ${c.title} from my calendar` : `Add ${c.title} to my calendar`}
        className={cn('w-20 max-sm:col-start-2 max-sm:row-span-2 max-sm:row-start-1 max-sm:w-17', added && 'border-mark/40! bg-mark-soft! text-mark!')}
        onClick={onToggle}
      >
        {added ? 'Added' : 'Add'}
      </Button>
    </li>
  )
}

export default function Competitions() {
  const { registered, toggleRegistered } = useApp()
  const { all, feeds, error, loading, refresh } = useContests()
  const { params, set } = useFilterParams()
  const { shown, addressOf } = useShownRole(params)
  const [day, setDay] = useState<string | null>(null)
  const wide = useWide()
  /** On a phone the calendar would be below the whole list, so there it is one or the other. */
  const inCalendar = !wide && params.get('view') === 'calendar'

  const text = params.get('q') ?? ''
  const tag = params.get('type') ?? ''
  const tags = [...new Set(all.map((c) => c.tag))].sort()
  const mine = useMemo(() => all.filter((c) => registered.includes(c.id)), [all, registered])
  const words = text.toLowerCase().split(/\s+/)
  const matching = all.filter(
    (c) =>
      (!shown || c.roles.includes(shown.id)) &&
      (!tag || c.tag === tag) &&
      words.every((w) => `${c.title} ${c.org} ${c.source}`.toLowerCase().includes(w)),
  )
  // A day on the calendar can hold something saved for another role.
  const list = day
    ? all.filter((c) => dayKey(c.startsAt) === day && (matching.includes(c) || mine.includes(c)))
    : matching
  const weeks = [...new Set(list.map((c) => weekLabel(c.startsAt)))]

  const failed = feeds.filter((f) => f.status === 'error').map((f) => f.label)
  const problem = [error && `Our listings didn’t load. ${error}`, failed.length > 0 && `${failed.join(' and ')} contests didn’t load.`]
    .filter(Boolean)
    .join(' ')
  const leetCodeGuessed = feeds.some((f) => f.status === 'computed')
  // Saved ids we can't show yet, because the list they belong to hasn't arrived. Others have closed.
  const waiting = registered.some(
    (id) => !mine.some((c) => c.id === id) && (loading || (id.startsWith('cf-') ? failed.length > 0 : Boolean(error))),
  )

  const pickDay = (picked: string | null) => {
    setDay(picked)
    if (!picked || !inCalendar) return
    set({ view: '' })
    window.scrollTo(0, 0)
  }
  const clear = (profile = '') => {
    set({ q: '', type: '', profile })
    setDay(null)
  }

  let body: ReactNode
  if (list.length) {
    body = weeks.map((week) => {
      const rows = list.filter((c) => weekLabel(c.startsAt) === week)
      return (
        <RowGroup key={week} title={week} count={rows.length}>
          {rows.map((c) => (
            <Row
              key={c.id}
              c={c}
              showRoles={!shown || !c.roles.includes(shown.id)}
              added={registered.includes(c.id)}
              onToggle={() => toggleRegistered(c.id)}
            />
          ))}
        </RowGroup>
      )
    })
  } else if (loading) {
    body = <RowSkeletons rows={7} />
  } else if (!all.length) {
    body = !problem && (
      <EmptyState title="Nothing is open right now" sub="New listings appear here as soon as an admin adds them." />
    )
  } else {
    const isFiltered = Boolean(text.trim() || tag || day)
    body = (
      <EmptyState
        title={
          problem
            ? 'Nothing that loaded matches these filters'
            : isFiltered || !shown
              ? 'No competition matches these filters'
              : `Nothing open for ${shown.label} right now`
        }
        sub={!isFiltered && !problem ? 'New ones appear here as soon as they are announced.' : undefined}
        action={
          isFiltered && shown ? (
            <Button onClick={() => clear(params.get('profile') ?? '')}>Clear filters</Button>
          ) : (
            <Button onClick={() => clear(addressOf('all'))}>Show all {all.length} for every role</Button>
          )
        }
      />
    )
  }

  return (
    <>
      <PageHeader
        title="Competitions"
        sub="Contests, hackathons and case competitions you can still enter. Times are in IST."
      />
      {!wide && (
        <div className="mb-8">
          <Tabs
            label="View"
            value={inCalendar ? 'calendar' : 'list'}
            onChange={(v) => set({ view: v === 'list' ? '' : v })}
            items={[
              { value: 'list', label: 'Open' },
              { value: 'calendar', label: 'My calendar', count: mine.length || undefined },
            ]}
          />
        </div>
      )}
      {!inCalendar && (
        <FilterBar
          count={loading ? (all.length ? 'Loading the rest…' : '\u00a0') : list.length ? `${list.length} open` : undefined}
        >
          <SearchField label="Search competitions" className="w-64" value={text} onChange={(q) => set({ q })} />
          <RoleSelect shown={shown?.id} onChange={(id) => set({ profile: addressOf(id) })} />
          <div className="w-40">
            <Select aria-label="Type" value={tag} onChange={(e) => set({ type: e.target.value })}>
              <option value="">Any type</option>
              {tags.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          </div>
          {day && (
            <Button variant="ghost" onClick={() => setDay(null)}>
              {istDate(`${day}T12:00:00+05:30`)} only <X className="size-3.5" />
            </Button>
          )}
        </FilterBar>
      )}

      <div className="grid items-start gap-x-14 max-lg:grid-cols-1 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div>
          {(problem || leetCodeGuessed) && !loading && (
            <div className="mb-6">
              <LoadError
                message={[problem, leetCodeGuessed && 'LeetCode’s list didn’t load, so its dates here are from its usual schedule.']
                  .filter(Boolean)
                  .join(' ')}
                onRetry={refresh}
              />
            </div>
          )}
          {!inCalendar && <div className="[&>section:first-child>h3]:pt-0">{body}</div>}
        </div>
        {(wide || inCalendar) && (
          <MyCalendar
            open={matching}
            mine={mine}
            waiting={waiting}
            day={day}
            onDay={pickDay}
            onRemove={toggleRegistered}
          />
        )}
      </div>
    </>
  )
}
