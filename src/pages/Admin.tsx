import { useState } from 'react'
import { Link } from 'react-router-dom'
import CompetitionsPanel from '@/components/admin/CompetitionsPanel'
import PeoplePanel from '@/components/admin/PeoplePanel'
import ServerPanel from '@/components/admin/ServerPanel'
import { ModerationQueue } from '@/components/forum/ModerationQueue'
import { Button } from '@/components/ui/Button'
import { EmptyState, PageHeader } from '@/components/ui/Page'
import { Tabs } from '@/components/ui/Tabs'
import { useApp } from '@/context/AppContext'

export default function Admin() {
  const { isAdmin } = useApp()
  const [tab, setTab] = useState<'moderation' | 'competitions' | 'people' | 'server'>('moderation')

  if (!isAdmin) {
    return (
      <EmptyState
        title="Only admins can open this page"
        action={
          <Link to="/">
            <Button variant="secondary">Back to dashboard</Button>
          </Link>
        }
      />
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin"
        actions={
          <Tabs
            label="Admin section"
            value={tab}
            onChange={setTab}
            items={[
              { value: 'moderation', label: 'Reported posts' },
              { value: 'competitions', label: 'Competitions' },
              { value: 'people', label: 'People' },
              { value: 'server', label: 'Server' },
            ]}
          />
        }
      />
      {tab === 'moderation' && <ModerationQueue />}
      {tab === 'competitions' && <CompetitionsPanel />}
      {tab === 'people' && <PeoplePanel />}
      {tab === 'server' && <ServerPanel />}
    </div>
  )
}
