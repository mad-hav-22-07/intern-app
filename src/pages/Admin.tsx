import { Link, useSearchParams } from 'react-router-dom'
import CompetitionsPanel from '@/components/admin/CompetitionsPanel'
import PeoplePanel from '@/components/admin/PeoplePanel'
import ServerPanel from '@/components/admin/ServerPanel'
import { ModerationQueue } from '@/components/forum/ModerationQueue'
import { buttonClass } from '@/components/ui/Button'
import { EmptyState, PageHeader } from '@/components/ui/Page'
import { Tabs } from '@/components/ui/Tabs'
import { useApp } from '@/context/AppContext'

const TABS = [
  { value: 'moderation', label: 'Reported posts' },
  { value: 'competitions', label: 'Competitions' },
  { value: 'people', label: 'People' },
  { value: 'server', label: 'Server' },
] as const
type Tab = (typeof TABS)[number]['value']

export default function Admin() {
  const { isAdmin } = useApp()
  const [params, setParams] = useSearchParams()
  const tab: Tab = TABS.find((t) => t.value === params.get('tab'))?.value ?? 'moderation'

  if (!isAdmin) {
    return (
      <>
        <PageHeader title="Admin" />
        <EmptyState
          title="Only admins can open this page"
          action={<Link to="/" className={buttonClass()}>Go to Home</Link>}
        />
      </>
    )
  }

  return (
    <>
      <PageHeader title="Admin" sub="What students reported, the competition listings, and how the site is doing." />
      <div className="mb-8">
        <Tabs
          label="Admin section"
          value={tab}
          onChange={(next: Tab) => setParams(next === 'moderation' ? {} : { tab: next }, { replace: true })}
          items={[...TABS]}
        />
      </div>
      {tab === 'moderation' && <ModerationQueue />}
      {tab === 'competitions' && <CompetitionsPanel />}
      {tab === 'people' && <PeoplePanel />}
      {tab === 'server' && <ServerPanel />}
    </>
  )
}
