import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check } from 'lucide-react'
import type { ForumStats } from '@shared/contracts/forum'
import { ProfileForm } from '@/components/account/ProfileForm'
import { StreakPanel } from '@/components/account/StreakPanel'
import { Card, CardHead } from '@/components/ui/Card'
import { Checkbox } from '@/components/ui/Field'
import { PageHeader } from '@/components/ui/Page'
import { Progress } from '@/components/ui/Progress'
import { useApp } from '@/context/AppContext'
import { COMMON_SECTION, RESUME_SECTION, ROLES, ROLE_MAP, type Resource } from '@/data/roles'
import { api } from '@/lib/api'
import { useTrackProgress } from '@/lib/useTrackProgress'

function TrackProgress() {
  const { profile, done } = useApp()
  const progress = useTrackProgress()

  const rows = useMemo(() => {
    const tracks = progress?.itemsByTrack
    const ticked = new Set(progress ? done.flatMap(progress.copiesOf) : done)
    // A resource with its own tracker is finished when everything in the tracker is.
    const isDone = (r: Resource) => {
      const items = r.track ? (tracks?.[r.track] ?? []) : []
      return items.length ? items.every((id) => ticked.has(id)) : ticked.has(r.id)
    }
    const row = (label: string, resources: Resource[]) => ({
      label,
      total: resources.length,
      finished: resources.filter(isDone).length,
    })
    return [
      ...profile.targetRoles.map((id) =>
        row(ROLE_MAP[id].label, ROLE_MAP[id].sections.flatMap((s) => s.resources)),
      ),
      row('For every role', [...RESUME_SECTION.resources, ...COMMON_SECTION.resources]),
    ]
  }, [profile.targetRoles, done, progress])

  return (
    <Card>
      <CardHead title="Study material finished" />
      <ul className="divide-y divide-line px-5 pb-2 pt-2">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center gap-4 py-3 text-sm">
            <span className="w-40 shrink-0">{r.label}</span>
            <Progress className="flex-1" value={(r.finished / r.total) * 100} />
            <span className="w-14 shrink-0 text-right text-xs tabular-nums text-muted">
              {r.finished} of {r.total}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function TargetRoles() {
  const { profile, toggleRole } = useApp()
  return (
    <Card>
      <CardHead
        title="Target roles"
        sub="These decide what your dashboard, daily challenge and competitions show. Changes save as you click."
      />
      <div className="grid gap-2 p-5 sm:grid-cols-2">
        {ROLES.map((r) => (
          <Checkbox
            key={r.id}
            checked={profile.targetRoles.includes(r.id)}
            onChange={() => toggleRole(r.id)}
            label={r.label}
            sub={r.companies.slice(0, 3).join(', ')}
          />
        ))}
      </div>
    </Card>
  )
}

function Forum({ stats, failed, onRetry }: { stats: ForumStats | null; failed: boolean; onRetry: () => void }) {
  const rows: [string, number | undefined][] = [
    ['Posts', stats?.posts],
    ['Comments', stats?.comments],
    ['Karma', stats?.karma],
  ]
  return (
    <Card>
      <CardHead title="Forum" />
      {failed ? (
        <p role="alert" className="px-5 pb-5 pt-3 text-xs text-muted">
          Your forum numbers didn't load.{' '}
          <button type="button" onClick={onRetry} className="font-medium text-accent hover:underline">
            Try again
          </button>
        </p>
      ) : (
        <dl className="grid grid-cols-3 px-5 pb-5 pt-3">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums">{value ?? '…'}</dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  )
}

function Milestones({ forumPosts }: { forumPosts: number }) {
  const { streak, done, registered } = useApp()
  const goals: [string, number, number][] = [
    ['7-day streak', streak.best, 7],
    ['14-day streak', streak.best, 14],
    ['30-day streak', streak.best, 30],
    ['10 items ticked off', done.length, 10],
    ['3 competitions on your calendar', registered.length, 3],
    ['First forum post or comment', forumPosts, 1],
  ]
  return (
    <Card>
      <CardHead title="Milestones" />
      <ul className="divide-y divide-line px-5 pb-2 pt-2">
        {goals.map(([label, now, goal]) => (
          <li key={label} className="flex items-center justify-between gap-3 py-2.5 text-sm">
            <span className={now >= goal ? undefined : 'text-muted'}>{label}</span>
            {now >= goal ? (
              <Check className="size-4 text-accent" aria-label="Reached" />
            ) : (
              <span className="text-xs tabular-nums text-muted">
                {now} of {goal}
              </span>
            )}
          </li>
        ))}
      </ul>
    </Card>
  )
}

export default function ProfilePage() {
  const { profile, setProfile } = useApp()
  const [stats, setStats] = useState<ForumStats | null>(null)
  const [statsFailed, setStatsFailed] = useState(false)

  const loadStats = useCallback(() => {
    setStatsFailed(false)
    api.get<ForumStats>('/forum/stats').then(setStats, () => setStatsFailed(true))
  }, [])
  useEffect(loadStats, [loadStats])

  const { name, rollNo, branch, year } = profile
  // Until a student adds their name, it is their roll number.
  const details = [name !== rollNo && rollNo, branch, year].filter(Boolean).join(' · ')

  return (
    <div>
      <PageHeader title={name} sub={details} />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <ProfileForm profile={profile} onSave={setProfile} />
          <TargetRoles />
          <TrackProgress />
        </div>
        <div className="space-y-6">
          <StreakPanel />
          <Milestones forumPosts={stats ? stats.posts + stats.comments : 0} />
          <Forum stats={stats} failed={statsFailed} onRetry={loadStats} />
        </div>
      </div>
    </div>
  )
}
