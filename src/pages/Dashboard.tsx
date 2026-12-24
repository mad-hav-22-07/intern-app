import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Check } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button, buttonClass } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { CheckMark, Checkbox } from '@/components/ui/Field'
import { PageHeader, SectionTitle, Skeleton } from '@/components/ui/Page'
import { Tabs } from '@/components/ui/Tabs'
import { useApp } from '@/context/AppContext'
import { daysUntil, istDate, istTime, relativeLabel } from '@/data/competitions'
import { KIND_LABEL } from '@/data/daily'
import { COMMON_SECTION, RESUME_SECTION, ROLES, ROLE_MAP, type Resource, type ResourceKind, type RoleId } from '@/data/roles'
import { useContests } from '@/hooks/useContests'
import { cn } from '@/lib/cn'
import { dailyFor, solveKey } from '@/lib/daily'
import { useTrackProgress } from '@/lib/useTrackProgress'

const KIND: Record<ResourceKind, string> = {
  sheet: 'Problem set',
  book: 'Book',
  course: 'Course',
  video: 'Video',
  platform: 'Website',
  doc: 'Reading',
  alert: 'Alerts',
  project: 'Project',
}

type ResourceState = {
  isDone: boolean
  /** Items ticked in the tracker. Null when there is no tracker, or it is still loading. */
  items: { done: number; total: number; lastTick: number } | null
  effort?: string
}

/** A resource with a tracker is done when every item in it is. The rest have one checkbox. */
function useResourceState() {
  const { done } = useApp()
  const progress = useTrackProgress()

  return useMemo(() => {
    const position = new Map(done.map((id, i) => [id, i]))
    const ticked = new Set(progress ? done.flatMap(progress.copiesOf) : done)
    const stateOf = (r: Resource): ResourceState => {
      if (!r.track) return { isDone: ticked.has(r.id), items: null, effort: r.effort }
      if (!progress) return { isDone: false, items: null }
      const ids = progress.itemsByTrack[r.track]
      const count = ids.filter((id) => ticked.has(id)).length
      // Ticks made in this tracker, not ones it shares with another list.
      const lastTick = Math.max(-1, ...ids.flatMap((id) => position.get(id) ?? []))
      return {
        isDone: count === ids.length,
        items: { done: count, total: ids.length, lastTick },
        effort: progress.effortByTrack[r.track],
      }
    }
    return { stateOf, loading: progress === null }
  }, [done, progress])
}

function ResourceLink({ resource, className, children }: { resource: Resource; className: string; children: ReactNode }) {
  const { track, url } = resource
  if (track) return <Link to={`/study/${track}`} className={className}>{children}</Link>
  if (url?.startsWith('/')) return <Link to={url} className={className}>{children}</Link>
  if (url) return <a href={url} target="_blank" rel="noreferrer" className={className}>{children}</a>
  return <div className={className}>{children}</div>
}

function TodaysChallenge({ role }: { role: RoleId }) {
  const { profile, solvedDaily } = useApp()
  const item = dailyFor(role)
  const others = profile.targetRoles.filter(
    (r) => r !== role && dailyFor(r) && !solvedDaily.includes(solveKey(r)),
  )
  if (!item) return null
  const solved = solvedDaily.includes(solveKey(role))

  return (
    <Card className="flex flex-col p-6">
      <div className="flex items-start justify-between gap-4">
        <h2 className="text-base font-semibold">{item.title}</h2>
        {solved && (
          <Badge tone="accent">
            <Check className="size-3" /> Done
          </Badge>
        )}
      </div>
      <p className="mt-0.5 text-xs text-muted">
        {KIND_LABEL[item.kind]} · {item.difficulty}
      </p>
      <p className="mb-5 mt-3 line-clamp-3 max-w-prose text-sm">{item.prompt}</p>
      <div className="mt-auto flex items-center gap-4">
        <Link to={`/daily?role=${role}`} className={buttonClass(solved ? 'secondary' : 'primary')}>
          {solved ? 'Look at it again' : "Start today's challenge"}
        </Link>
        {others.length > 0 && (
          <p className="text-xs text-muted">
            Also waiting:{' '}
            {others.map((r, i) => (
              <span key={r}>
                {i > 0 && ', '}
                <Link to={`/daily?role=${r}`} className="font-medium text-accent hover:underline">
                  {ROLE_MAP[r].label}
                </Link>
              </span>
            ))}
          </p>
        )}
      </div>
    </Card>
  )
}

function DailyGoal() {
  const { streak, dailyGoal } = useApp()
  const { todayCount } = streak

  return (
    <Card className="p-6">
      <h2 className="text-sm font-semibold">Daily goal</h2>
      <p className="mt-2 text-xl font-semibold tabular-nums">
        {todayCount}{' '}
        <span className="text-sm font-normal text-muted">
          {todayCount > dailyGoal ? `done today, goal ${dailyGoal}` : `of ${dailyGoal} done today`}
        </span>
      </p>
      <div className="mt-3 flex gap-1" aria-hidden>
        {Array.from({ length: dailyGoal }, (_, i) => (
          <span key={i} className={cn('h-1.5 flex-1 rounded-full', i < todayCount ? 'bg-accent' : 'bg-line')} />
        ))}
      </div>
      <p className="mt-3 text-xs text-muted">
        {todayCount >= dailyGoal
          ? 'Goal met. Anything more today is extra.'
          : 'A challenge, a solved problem or a ticked item each count as one.'}
      </p>
    </Card>
  )
}

function WhereYouLeftOff({ role }: { role: RoleId }) {
  const { stateOf, loading } = useResourceState()
  const linked = ROLE_MAP[role].sections.map((s) => s.resources.filter((r) => r.track || r.url))
  const hasLinks = linked.some((section) => section.length > 0)
  const unfinished = linked.map((section) =>
    section
      .map((resource) => ({ resource, state: stateOf(resource) }))
      .filter(({ state }) => !state.isDone),
  )

  const started = unfinished
    .flat()
    .filter(({ state }) => state.items && state.items.lastTick >= 0)
    .sort((a, b) => b.state.items!.lastTick - a.state.items!.lastTick)
  const firstOfEachSection = unfinished.flatMap((section) => section.slice(0, 1))
  const rows = (started.length ? started : firstOfEachSection).slice(0, 3)

  return (
    <section>
      <SectionTitle>{started.length ? 'Where you left off' : 'Start here'}</SectionTitle>
      <Card className="divide-y divide-line">
        {loading ? (
          <LoadingRows />
        ) : rows.length ? (
          rows.map(({ resource, state }) => (
            <ResourceLink
              key={resource.id}
              resource={resource}
              className="flex h-14 items-center gap-4 px-4 transition-colors duration-150 hover:bg-surface-2"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{resource.title}</span>
                <span className="block truncate text-xs tabular-nums text-muted">
                  {state.items?.done
                    ? `${state.items.done} of ${state.items.total} done`
                    : [resource.by ?? KIND[resource.kind], state.effort].filter(Boolean).join(' · ')}
                </span>
              </span>
              <span className="shrink-0 text-xs font-medium text-accent">
                {state.items?.done ? 'Continue' : 'Open'}
              </span>
            </ResourceLink>
          ))
        ) : (
          <p className="p-4 text-sm text-muted">
            {hasLinks
              ? `You have finished everything with a link for ${ROLE_MAP[role].label}.`
              : `No links for ${ROLE_MAP[role].label} yet. Use the list below as a checklist.`}
          </p>
        )}
      </Card>
    </section>
  )
}

function ComingUp({ role }: { role: RoleId }) {
  const { registered } = useApp()
  const { all, loading } = useContests()
  const now = Date.now()
  const rows = all
    .filter((c) => Date.parse(c.startsAt) > now && (registered.includes(c.id) || c.roles.includes(role)))
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
    .slice(0, 3)

  return (
    <section>
      <SectionTitle
        right={
          <Link to="/competitions" className="text-xs font-medium text-accent hover:underline">
            All competitions
          </Link>
        }
      >
        Next deadlines
      </SectionTitle>
      <Card className="divide-y divide-line">
        {loading && !rows.length ? (
          <LoadingRows />
        ) : rows.length ? (
          rows.map((c) => {
            const soon = daysUntil(c.startsAt) <= 1
            return (
              <Link
                key={c.id}
                to="/competitions"
                className="flex h-14 items-center gap-4 px-4 transition-colors duration-150 hover:bg-surface-2"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{c.title}</span>
                  <span className="block truncate text-xs text-muted">
                    {c.org}
                    {registered.includes(c.id) && ' · on your calendar'}
                  </span>
                </span>
                <span className="shrink-0 text-right text-xs tabular-nums">
                  <span className={cn('block font-medium', soon && 'text-warn')}>
                    {soon ? relativeLabel(c.startsAt) : istDate(c.startsAt)}
                  </span>
                  <span className="block text-muted">{istTime(c.startsAt)}</span>
                </span>
              </Link>
            )
          })
        ) : (
          <p className="p-4 text-sm text-muted">No dates for {ROLE_MAP[role].label} right now.</p>
        )}
      </Card>
    </section>
  )
}

function LoadingRows() {
  return [0, 1, 2].map((i) => (
    <div key={i} className="flex h-14 flex-col justify-center gap-2 px-4">
      <Skeleton className="h-3 w-48" />
      <Skeleton className="h-2.5 w-28" />
    </div>
  ))
}

/** Fills up like a clock face as items in the tracker are ticked. */
function Dial({ value }: { value: number }) {
  return (
    <span
      aria-hidden
      className="size-4 rounded-full border border-muted/60"
      style={{ background: `conic-gradient(var(--accent) ${value * 360}deg, transparent 0)` }}
    />
  )
}

function MaterialRow({ resource, state }: { resource: Resource; state: ResourceState }) {
  const { toggleDone } = useApp()
  const { title, by, note, kind, url, track } = resource
  const { isDone, items, effort } = state

  return (
    <li className="flex h-11 items-center gap-3 pl-3 pr-4 transition-colors duration-150 hover:bg-surface-2">
      {track ? (
        <span className="grid size-6 shrink-0 place-items-center">
          {isDone ? (
            <Check className="size-4 text-accent" aria-label="Done" />
          ) : (
            <Dial value={items ? items.done / items.total : 0} />
          )}
        </span>
      ) : (
        <button
          type="button"
          role="checkbox"
          aria-checked={isDone}
          aria-label={`${title} done`}
          onClick={() => toggleDone(resource.id)}
          className="grid size-6 shrink-0 place-items-center rounded-md"
        >
          <CheckMark checked={isDone} />
        </button>
      )}

      <ResourceLink resource={resource} className="group flex h-full min-w-0 flex-1 items-center gap-3">
        <span className="flex min-w-0 max-w-[55%] shrink-0 items-baseline gap-2 text-sm">
          <span className={cn('truncate font-medium', isDone && 'text-muted', (track || url) && 'group-hover:underline')}>
            {title}
          </span>
          {by && <span className="shrink-0 text-xs text-muted">{by}</span>}
          {url && !track && !url.startsWith('/') && (
            <ArrowUpRight className="size-3.5 shrink-0 self-center text-muted" aria-label="Opens in a new tab" />
          )}
        </span>
        {note && (
          <span title={note} className="min-w-0 flex-1 truncate text-xs text-muted">
            {note}
          </span>
        )}
      </ResourceLink>

      {items && (
        <span className="shrink-0 text-xs tabular-nums text-muted">
          {items.done}/{items.total}
        </span>
      )}
      <span className="w-40 shrink-0 truncate text-right text-xs text-muted">
        {effort ? `${KIND[kind]} · ${effort}` : KIND[kind]}
      </span>
    </li>
  )
}

function Material({ role }: { role: RoleId }) {
  const { stateOf } = useResourceState()

  return (
    <section>
      <SectionTitle
        right={
          <Link to="/profile" className="text-xs font-medium text-accent hover:underline">
            Change roles
          </Link>
        }
      >
        {ROLE_MAP[role].label} material
      </SectionTitle>
      <Card className="overflow-hidden">
        {[...ROLE_MAP[role].sections, RESUME_SECTION, COMMON_SECTION].map((section) => {
          const rows = section.resources.map((resource) => ({ resource, state: stateOf(resource) }))
          return (
            <div key={section.id} className="border-t border-line first:border-t-0">
              <h3 className="flex items-center justify-between bg-surface-2 px-4 py-2 text-xs font-medium">
                {section.title}
                <span className="font-normal tabular-nums text-muted">
                  {rows.filter((r) => r.state.isDone).length} of {rows.length} done
                </span>
              </h3>
              <ul className="divide-y divide-line-soft border-t border-line">
                {rows.map(({ resource, state }) => (
                  <MaterialRow key={resource.id} resource={resource} state={state} />
                ))}
              </ul>
            </div>
          )
        })}
      </Card>
    </section>
  )
}

function ChooseRoles() {
  const { setProfile } = useApp()
  const [roles, setRoles] = useState<RoleId[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    setSaving(true)
    setError(null)
    try {
      await setProfile({ targetRoles: roles })
    } catch (e) {
      setError((e as Error).message)
      setSaving(false)
    }
  }

  return (
    <div className="max-w-xl">
      <PageHeader
        title="Which roles are you preparing for?"
        sub="Your daily challenge, material and deadlines come from these. You can change them later in your profile."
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

export default function Dashboard() {
  const { profile } = useApp()
  const roles = profile.targetRoles
  const [picked, setPicked] = useState<RoleId>()
  if (!roles.length) return <ChooseRoles />
  const role = picked && roles.includes(picked) ? picked : roles[0]

  return (
    <>
      <PageHeader
        title="Today"
        sub={new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
        actions={
          roles.length > 1 && (
            <Tabs
              label="Role"
              value={role}
              onChange={setPicked}
              items={roles.map((r) => ({ value: r, label: ROLE_MAP[r].label }))}
            />
          )
        }
      />
      <div className="space-y-8">
        <div className="grid grid-cols-[1fr_18rem] gap-4">
          <TodaysChallenge role={role} />
          <DailyGoal />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <WhereYouLeftOff role={role} />
          <ComingUp role={role} />
        </div>
        <Material role={role} />
      </div>
    </>
  )
}
