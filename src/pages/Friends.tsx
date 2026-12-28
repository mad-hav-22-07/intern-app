import { lazy, Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { FriendsOverview } from '@shared/contracts/friends'
import { AddFriend } from '@/components/friends/AddFriend'
import { FriendList } from '@/components/friends/FriendList'
import { Leaderboard } from '@/components/friends/Leaderboard'
import { Requests } from '@/components/friends/Requests'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { BrowserNotices } from '@/components/friends/BrowserNotices'
import { useApi } from '@/components/friends/useApi'
import { useChallengeList } from '@/components/friends/useChallenge'
import { Button } from '@/components/ui/Button'
import { PageHeader, SectionTitle } from '@/components/ui/Page'
import { Tabs } from '@/components/ui/Tabs'
import { useChallenges } from '@/context/ChallengesContext'
import { useWide } from '@/hooks/useWide'

const Challenges = lazy(() => import('@/components/friends/Challenges'))
const ChallengeModal = lazy(() => import('@/components/friends/ChallengeModal'))

const TABS = ['friends', 'leaderboard', 'challenges'] as const
type Tab = (typeof TABS)[number]

export default function Friends() {
  const [params, setParams] = useSearchParams()
  const tab = TABS.find((t) => t === params.get('tab')) ?? 'friends'
  const showTab = (next: Tab) => setParams(next === 'friends' ? {} : { tab: next }, { replace: true })

  const overview = useApi<FriendsOverview>('/friends')
  const challenges = useChallengeList()
  const { waiting, friendRequests, refresh } = useChallenges()
  useEffect(() => {
    if (overview.data && overview.data.incoming.length !== friendRequests) void overview.reload()
  }, [friendRequests])
  const wide = useWide()
  const [said, setSaid] = useState('')

  // `?paper=` comes from the Mock exams page, with the paper already picked.
  const paper = params.get('paper')
  const [draft, setDraft] = useState<{ opponentId?: string; examId?: string } | null>(
    paper ? { examId: paper } : null,
  )

  const header = (
    <PageHeader
      title="Friends"
      sub="Compare streaks with your batchmates and challenge them to mock exams."
      actions={
        !!overview.data?.friends.length && (
          <Button variant="primary" onClick={() => setDraft({})}>Challenge a friend</Button>
        )
      }
    />
  )
  if (!overview.data) {
    return (
      <>
        {header}
        {overview.error ? <LoadError message={overview.error} onRetry={overview.reload} /> : <RowSkeletons />}
      </>
    )
  }

  const { friends, incoming, outgoing } = overview.data
  // Someone with no friends yet gets just the search box, unless they have old challenges to see.
  const hasTabs = friends.length > 0 || Boolean(challenges.data?.length)
  const view = hasTabs ? tab : 'friends'
  const add = (
    <>
      {incoming.length > 0 && (
        <Requests title="Requests for you" requests={incoming} canAccept onChange={() => Promise.all([overview.reload(), refresh()])} say={setSaid} />
      )}
      <section>
        <SectionTitle>Add a friend</SectionTitle>
        {!friends.length && (
          <p className="-mt-1 mb-4 text-sm text-muted">
            Search for someone in your batch. Once they accept, you’ll see each other’s streak, how much you each did
            per day and problems solved, and can challenge each other to mock exams.
          </p>
        )}
        <AddFriend onChange={overview.reload} autoFocus={wide && !friends.length} />
      </section>
    </>
  )
  const sent = outgoing.length > 0 && (
    <Requests title="Requests you sent" requests={outgoing} onChange={overview.reload} say={setSaid} />
  )
  const list = <FriendList friends={friends} onChallenge={(f) => setDraft({ opponentId: f.id })} />

  return (
    <>
      {header}
      <p role="status" className="sr-only">{said}</p>
      {overview.error && (
        <div className="mb-8">
          <LoadError message={overview.error} onRetry={overview.reload} />
        </div>
      )}
      {hasTabs && (
        <div className="mb-8">
          <Tabs
            label="Friends"
            value={tab}
            onChange={showTab}
            items={[
              { value: 'friends', label: 'Friends', count: friends.length },
              { value: 'leaderboard', label: 'Leaderboard' },
              { value: 'challenges', label: 'Challenges', count: waiting || undefined },
            ]}
          />
        </div>
      )}

      {view === 'friends' && !friends.length && <div className="max-w-xl space-y-10">{add}{sent}</div>}
      {view === 'friends' && friends.length > 0 && wide && (
        <div className="grid grid-cols-[minmax(0,1fr)_16rem] items-start gap-x-14">
          {list}
          <div className="space-y-10">{add}{sent}</div>
        </div>
      )}
      {/* Below a long list nobody would see that someone is waiting for them. */}
      {view === 'friends' && friends.length > 0 && !wide && (
        <div className="space-y-10">
          {add}
          <section>
            <SectionTitle>Your friends</SectionTitle>
            {list}
          </section>
          {sent}
        </div>
      )}

      {view === 'leaderboard' && <Leaderboard />}

      {view === 'challenges' && <BrowserNotices className="mb-8" />}
      {view === 'challenges' && challenges.error && (
        <div className="mb-8">
          <LoadError message={challenges.error} onRetry={challenges.reload} />
        </div>
      )}
      {view === 'challenges' && !challenges.data && !challenges.error && <RowSkeletons />}
      {view === 'challenges' && challenges.data && (
        <Suspense fallback={<RowSkeletons />}>
          <Challenges
            challenges={challenges.data}
            onNew={friends.length ? () => setDraft({}) : undefined}
          />
        </Suspense>
      )}

      {draft && friends.length > 0 && (
        <Suspense fallback={null}>
          <ChallengeModal
            {...draft}
            friends={friends}
            onClose={() => {
              setDraft(null)
              showTab(tab)
            }}
          />
        </Suspense>
      )}
    </>
  )
}
