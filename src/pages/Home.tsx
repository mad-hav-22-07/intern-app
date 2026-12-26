import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check } from 'lucide-react'
import { INTERVIEWS_OPEN } from '@shared/interviewsOpen'
import { LoadError } from '@/components/friends/Status'
import { ResourceLink } from '@/components/study/ResourceLink'
import { Button, buttonClass } from '@/components/ui/Button'
import { Checkbox } from '@/components/ui/Field'
import { PageHeader, SectionTitle, Skeleton } from '@/components/ui/Page'
import { Progress } from '@/components/ui/Progress'
import { useApp } from '@/context/AppContext'
import { useRole } from '@/context/useRole'
import { dayKey, daysUntil, istDate, istTime, relativeLabel } from '@/data/competitions'
import { KIND_LABEL } from '@/data/daily'
import { ROLES, type Resource, type Role, type RoleId } from '@/data/roles'
import { useContests } from '@/hooks/useContests'
import { phoneToTop, useWide } from '@/hooks/useWide'
import { cn } from '@/lib/cn'
import { dailyFor, solveKey } from '@/lib/daily'
import { KIND, useResourceState, type ResourceState } from '@/lib/useResourceState'

const COUNTS = `Today’s question, a solved problem, a ticked item, a mock exam${INTERVIEWS_OPEN ? ' or interview' : ''}, or a forum post under your name each count as one.`

function DailyGoal() {
  const { streak, dailyGoal } = useApp()
  const { todayCount } = streak

  return (
    <div data-tour="goal" className="ml-auto w-44 max-lg:w-full" title={COUNTS}>
      <p className="text-xs tabular-nums">
        {todayCount > dailyGoal ? `${todayCount} done today, goal ${dailyGoal}` : `${todayCount} of ${dailyGoal} done today`}
      </p>
      <div className="mt-2 flex gap-1" aria-hidden>
        {Array.from({ length: dailyGoal }, (_, i) => (
          <span key={i} className={cn('h-1.5 flex-1 rounded-full', i < todayCount ? 'bg-mark' : 'bg-line')} />
        ))}
      </div>
      <p className="mt-2 text-xs text-muted lg:hidden">{COUNTS}</p>
    </div>
  )
}

function TodaysQuestion({ role }: { role: Role }) {
  const { solvedDaily } = useApp()
  const item = dailyFor(role.id)
  if (!item) return null
  const solved = solvedDaily.includes(solveKey(role.id))

  return (
    <section className="rounded-2xl border border-line bg-surface p-8 max-sm:p-5">
      <p className="text-xs text-muted">
        {KIND_LABEL[item.kind]} for {role.label}, {item.difficulty.toLowerCase()}
      </p>
      <h2 className="mt-1.5 text-xl font-semibold">{item.title}</h2>
      <p className="mt-3 line-clamp-4 max-w-[65ch] text-base leading-relaxed">{item.prompt}</p>
      <div className="mt-6 flex items-center gap-4 max-lg:flex-wrap max-lg:gap-y-5">
        <Link to={`/daily?role=${role.id}`} className={buttonClass(solved ? 'secondary' : 'primary')}>
          {solved ? 'Look at it again' : 'Answer today’s question'}
        </Link>
        {solved && (
          <p className="flex items-center gap-1.5 text-sm font-medium text-correct">
            <Check className="size-4" /> Done
          </p>
        )}
        <DailyGoal />
      </div>
    </section>
  )
}

function StudyRow({ resource, state }: { resource: Resource; state: ResourceState }) {
  return (
    <ResourceLink resource={resource} className="group flex h-17 items-center gap-6 outline-offset-[-2px] max-sm:h-auto max-sm:min-h-17 max-sm:gap-4 max-sm:py-3">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium group-hover:underline max-sm:whitespace-normal">{resource.title}</span>
        <span className="block truncate text-xs text-muted max-sm:whitespace-normal">
          {state.items?.next ? `Next: ${state.items.next}` : [resource.by, KIND[resource.kind]].filter(Boolean).join(' · ')}
        </span>
      </span>
      {state.items?.done ? (
        <span className="w-40 shrink-0 max-sm:w-24">
          <span className="mb-1.5 block text-xs tabular-nums text-muted">
            {state.items.done} of {state.items.total} done
          </span>
          <Progress value={(state.items.done / state.items.total) * 100} />
        </span>
      ) : (
        <span className="shrink-0 text-xs text-muted first-letter:uppercase">{state.effort}</span>
      )}
    </ResourceLink>
  )
}

/** What they ticked last, then the first thing in each section they haven't started, four rows in all. */
function Study({ role }: { role: Role }) {
  const { stateOf, loading, failed, retry } = useResourceState()
  const linked = role.sections.map((s) => s.resources.filter((r) => r.track || r.url))
  const unfinished = linked.map((section) =>
    section
      .map((resource) => ({ resource, state: stateOf(resource) }))
      .filter(({ state }) => !state.isDone),
  )
  const isStarted = ({ state }: { state: ResourceState }) => !!state.items && state.items.lastTick >= 0

  const started = unfinished
    .flat()
    .filter(isStarted)
    .sort((a, b) => b.state.items!.lastTick - a.state.items!.lastTick)
    .slice(0, 4)
  const fresh = unfinished
    .filter((section) => !section.some(isStarted))
    .flatMap((section) => section.slice(0, 1))
    .slice(0, 4 - started.length)
  const groups = [
    { title: 'Where you left off', rows: started },
    { title: started.length ? 'Start next' : 'Start here', rows: fresh },
  ].filter((g) => g.rows.length)
  const all = (
    <Link to="/material" className="link tap text-xs">
      All {role.label} material
    </Link>
  )

  if (failed) {
    return (
      <section>
        <SectionTitle right={all}>Study material</SectionTitle>
        <LoadError message="The study material didn’t load. Try again, or reload the page." onRetry={retry} />
      </section>
    )
  }
  if (loading || !groups.length) {
    return (
      <section>
        <SectionTitle right={all}>Study material</SectionTitle>
        <div className="divide-y divide-line-soft border-t border-line">
          {loading ? (
            <LoadingRows count={4} />
          ) : (
            <p className="py-4 text-sm text-muted">
              {linked.flat().length
                ? `You have finished everything with a link for ${role.label}.`
                : `No links for ${role.label} yet. The study material works as a checklist.`}
            </p>
          )}
        </div>
      </section>
    )
  }
  return groups.map(({ title, rows }, i) => (
    <section key={title}>
      <SectionTitle right={i === 0 && all}>{title}</SectionTitle>
      <div className="divide-y divide-line-soft border-t border-line">
        {rows.map((row) => (
          <StudyRow key={row.resource.id} {...row} />
        ))}
      </div>
    </section>
  ))
}

function DueSoon({ role }: { role: Role }) {
  const { registered } = useApp()
  const { all, loading, error, refresh } = useContests()
  const now = Date.now()
  const rows = all
    .filter((c) => Date.parse(c.startsAt) > now && (registered.includes(c.id) || c.roles.includes(role.id)))
    .slice(0, 6)

  return (
    <section>
      <SectionTitle
        right={
          <Link to="/competitions" className="link tap text-xs">
            All competitions
          </Link>
        }
      >
        Due soon
      </SectionTitle>
      <div className="border-t border-line">
        {loading && !rows.length ? (
          <LoadingRows count={6} />
        ) : rows.length ? (
          <ol>
            {rows.map((c, i) => {
              const [weekday, day, month] = istDate(c.startsAt).split(' ')
              const sameDay = i > 0 && dayKey(rows[i - 1].startsAt) === dayKey(c.startsAt)
              const soon = daysUntil(c.startsAt) <= 1
              return (
                <li key={c.id} className="flex gap-4">
                  {/* A day with two deadlines shows its date once. */}
                  <p className={cn('w-11 shrink-0 py-3', !sameDay && i > 0 && 'border-t border-line-soft')}>
                    <span className={cn(sameDay && 'sr-only')}>
                      <span className="block text-xl font-semibold tabular-nums">{day}</span>
                      <span className="block text-2xs text-muted">{month}</span>
                    </span>
                  </p>
                  <Link
                    to={`/competitions?q=${encodeURIComponent(c.title)}${c.roles.includes(role.id) ? '' : '&profile=all'}`}
                    className={cn('group min-w-0 flex-1 py-3.5 outline-offset-[-2px]', i > 0 && 'border-t border-line-soft')}
                  >
                    <span className="line-clamp-2 wrap-anywhere text-sm font-medium group-hover:underline">{c.title}</span>
                    <span className="block truncate text-xs text-muted">
                      {c.org}
                      {registered.includes(c.id) && ', on your calendar'}
                    </span>
                    <span className="flex justify-between gap-3 text-xs tabular-nums text-muted">
                      <span>
                        {weekday}, {istTime(c.startsAt)}
                      </span>
                      <span className={cn(soon && 'font-medium text-warn')}>{relativeLabel(c.startsAt)}</span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ol>
        ) : error ? (
          <div className="py-4 text-sm">
            <p role="alert">{error}</p>
            <Button size="sm" className="mt-3" onClick={refresh}>
              Try again
            </Button>
          </div>
        ) : (
          <p className="py-4 text-sm text-muted">Nothing for {role.label} has a date right now.</p>
        )}
      </div>
    </section>
  )
}

function LoadingRows({ count }: { count: number }) {
  return Array.from({ length: count }, (_, i) => (
    <div key={i} className="flex h-17 flex-col justify-center gap-2">
      <Skeleton className="h-3.5 w-52" />
      <Skeleton className="h-3 w-32" />
    </div>
  ))
}

function ChooseRoles() {
  const { setProfile } = useApp()
  const wide = useWide()
  const [roles, setRoles] = useState<RoleId[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    setSaving(true)
    setError(null)
    try {
      await setProfile({ targetRoles: roles })
      phoneToTop()
    } catch (e) {
      setError((e as Error).message)
      setSaving(false)
    }
  }

  return (
    <div className="max-w-xl">
      <PageHeader
        title="Which roles are you preparing for?"
        sub={`Your daily question, material and deadlines come from these. You see one role at a time and can switch ${wide ? 'in the sidebar' : 'at the top of any page'}.`}
      />
      <div className="space-y-2">
        {ROLES.map((r) => (
          <Checkbox
            key={r.id}
            checked={roles.includes(r.id)}
            onChange={(on) => setRoles((prev) => (on ? [...prev, r.id] : prev.filter((x) => x !== r.id)))}
            label={r.label}
            sub={r.tagline}
          />
        ))}
      </div>
      <div className="mt-5 flex items-center gap-4">
        <Button variant="primary" className="w-40" disabled={!roles.length || saving} onClick={save}>
          {saving ? 'Saving…' : 'Save and continue'}
        </Button>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </div>
    </div>
  )
}

export default function Home() {
  const { role } = useRole()
  if (!role) return <ChooseRoles />

  return (
    <>
      <PageHeader title={new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })} />
      <div className="grid items-start gap-x-14 max-lg:grid-cols-1 max-lg:gap-y-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-10">
          <TodaysQuestion role={role} />
          <Study role={role} />
        </div>
        <DueSoon role={role} />
      </div>
    </>
  )
}
