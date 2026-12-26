import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { ForumStats } from '@shared/contracts/forum'
import { ProfileForm } from '@/components/account/ProfileForm'
import { StreakPanel } from '@/components/account/StreakPanel'
import { BrowserNotices } from '@/components/friends/BrowserNotices'
import { LoadError } from '@/components/friends/Status'
import { Checkbox } from '@/components/ui/Field'
import { PageHeader } from '@/components/ui/Page'
import { Progress } from '@/components/ui/Progress'
import { ThemeChoice } from '@/components/ui/ThemeChoice'
import { useApp } from '@/context/AppContext'
import { COMMON_SECTION, RESUME_SECTION, ROLES, ROLE_MAP, type Resource } from '@/data/roles'
import { useLeaving } from '@/hooks/useLeaving'
import { api } from '@/lib/api'
import { browserNotices } from '@/lib/browserNotices'
import { useWide } from '@/hooks/useWide'
import { useTrackProgress } from '@/lib/useTrackProgress'

function Section({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <section className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-x-10 border-t border-line py-8">
      <div className="max-lg:mb-4">
        <h2 className="text-base font-semibold text-balance">{title}</h2>
        <p className="mt-1 text-xs text-muted">{sub}</p>
      </div>
      <div className="max-w-4xl">{children}</div>
    </section>
  )
}

function TargetRoles() {
  const { profile, toggleRole } = useApp()
  return (
    <div className="grid grid-cols-2 gap-2 max-sm:grid-cols-1">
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
  )
}

function StudyProgress() {
  const { profile, done } = useApp()
  const { data: progress, failed, retry } = useTrackProgress()

  const rows = useMemo(() => {
    const tracks = progress?.itemsByTrack
    const ticked = new Set(progress ? done.flatMap(progress.copiesOf) : done)
    // A resource with its own tracker is done when everything in the tracker is.
    const isDone = (r: Resource) => {
      const items = r.track ? (tracks?.[r.track] ?? []) : []
      return items.length ? items.every((id) => ticked.has(id)) : ticked.has(r.id)
    }
    const row = (label: string, resources: Resource[]) => ({
      label,
      total: resources.length,
      done: resources.filter(isDone).length,
    })
    return [
      ...profile.targetRoles.map((id) =>
        row(ROLE_MAP[id].label, ROLE_MAP[id].sections.flatMap((s) => s.resources)),
      ),
      row('For every role', [...RESUME_SECTION.resources, ...COMMON_SECTION.resources]),
    ]
  }, [profile.targetRoles, done, progress])

  if (failed) return <LoadError message="Your progress didn’t load. Try again, or reload the page." onRetry={retry} />
  return (
    <ul className="divide-y divide-line-soft">
      {rows.map((r) => (
        <li key={r.label} className="flex items-center gap-6 py-3 text-sm first:pt-0 max-sm:flex-wrap max-sm:justify-between max-sm:gap-y-2">
          <span className="w-36 shrink-0">{r.label}</span>
          <Progress className="flex-1 max-sm:order-last max-sm:basis-full" value={(r.done / r.total) * 100} />
          <span className="w-28 shrink-0 text-right text-xs tabular-nums text-muted">
            {r.done} of {r.total} done
          </span>
        </li>
      ))}
    </ul>
  )
}

function ForumNumbers() {
  const [stats, setStats] = useState<ForumStats | null>(null)
  const [failed, setFailed] = useState(false)
  const leaving = useLeaving()
  const load = useCallback(() => {
    const { signal } = leaving.current
    setFailed(false)
    api.get<ForumStats>('/forum/stats', signal).then(setStats, () => !signal.aborted && setFailed(true))
  }, [leaving])
  useEffect(load, [load])

  if (failed) {
    return (
      <p role="alert" className="text-sm text-muted">
        Your forum numbers didn’t load.{' '}
        <button type="button" onClick={load} className="link">
          Try again
        </button>
      </p>
    )
  }
  const rows: [string, number | undefined][] = [
    ['Posts', stats?.posts],
    ['Comments', stats?.comments],
    ['Karma', stats?.karma],
  ]
  return (
    <dl className="flex gap-16">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-muted">{label}</dt>
          <dd className="mt-0.5 text-xl font-semibold tabular-nums">{value ?? '…'}</dd>
        </div>
      ))}
    </dl>
  )
}

export default function ProfilePage() {
  const { profile, setProfile } = useApp()
  const wide = useWide()
  const { name, rollNo, branch, year } = profile
  // Until a student adds their name, it is their roll number.
  const details = [name, name !== rollNo && rollNo, branch, year].filter(Boolean).join(' · ')

  return (
    <>
      <PageHeader title="Profile and settings" sub={details} />
      <Section
        title="Roles"
        sub={`Tick every role you’re preparing for. The site shows one at a time, and you switch ${wide ? 'in the sidebar. Each click' : 'at the top of any page. Each tick'} is saved.`}
      >
        <TargetRoles />
      </Section>
      <Section
        title="Your details"
        sub="Other students see your name, roll number, branch and roles. Your year, email and CGPA stay private."
      >
        <ProfileForm profile={profile} onSave={setProfile} />
      </Section>
      <Section
        title="Streak and daily goal"
        sub="Friends see your streak, how much you did each day and how many problems you’ve solved."
      >
        <StreakPanel />
      </Section>
      <Section
        title="Notifications"
        sub={
          browserNotices(rollNo) === 'unsupported'
            ? 'How you hear about challenges.'
            : 'Challenges always appear on the site. This switch is for the browser’s own notifications, in this browser only.'
        }
      >
        <BrowserNotices inProfile />
      </Section>
      <Section
        title="Light or dark"
        sub="Device follows the setting of your laptop or phone. Your choice is kept in this browser only."
      >
        <ThemeChoice className="lg:max-w-72" />
      </Section>
      <Section title="Study material" sub="How much of each role’s list you’ve done.">
        <StudyProgress />
      </Section>
      <Section title="Forum" sub="Karma is the votes on what you wrote, up minus down.">
        <ForumNumbers />
      </Section>
    </>
  )
}
