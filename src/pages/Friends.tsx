import { lazy, Suspense, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { Challenge, FriendsOverview } from '@shared/contracts/friends'
import { AddFriend } from '@/components/friends/AddFriend'
import { FriendList } from '@/components/friends/FriendList'
import { Leaderboard } from '@/components/friends/Leaderboard'
import { Requests } from '@/components/friends/Requests'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { stageOf } from '@/components/friends/challengeState'
import { useApi } from '@/components/friends/useApi'
import { Card, CardHead } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/Page'
import { Tabs } from '@/components/ui/Tabs'

const Challenges = lazy(() => import('@/components/friends/Challenges'))
const ChallengeModal = lazy(() => import('@/components/friends/ChallengeModal'))

const TABS = ['friends', 'leaderboard', 'challenges'] as const
type Tab = (typeof TABS)[number]

export default function Friends() {
  const [params, setParams] = useSearchParams()
  const tab = TABS.find((t) => t === params.get('tab')) ?? 'friends'
  const showTab = (next: Tab) => setParams(next === 'friends' ? {} : { tab: next }, { replace: true })

  const overview = useApi<FriendsOverview>('/friends')
  const challenges = useApi<Challenge[]>('/friends/challenges')

  // `?paper=` comes from the Mock exams page, with the paper already picked.
  const paper = params.get('paper')
  const [draft, setDraft] = useState<{ opponentId?: string; examId?: string } | null>(
    paper ? { examId: paper } : null,
  )

  const header = (
    <PageHeader title="Friends" sub="Compare streaks with your batchmates and challenge them to mock exams." />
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
  const waiting = challenges.data?.filter((c) => ['answer', 'ready'].includes(stageOf(c, Date.now()))).length
  // Someone with no friends yet gets just the search box, unless they have old challenges to see.
  const hasTabs = friends.length > 0 || Boolean(challenges.data?.length)
  const view = hasTabs ? tab : 'friends'
  const sidebar = (
    <>
      {incoming.length > 0 && (
        <Requests title="Requests for you" requests={incoming} canAccept onChange={overview.reload} />
      )}
      <Card>
        <CardHead
          title="Add a friend"
          sub={
            friends.length
              ? undefined
              : "Search for someone in your batch. Once they accept, you'll see each other's streak, how much you each did per day and problems solved, and can challenge each other to mock exams."
          }
        />
        <div className="p-5 pt-3">
          <AddFriend onChange={overview.reload} autoFocus={!friends.length} />
        </div>
      </Card>
      {outgoing.length > 0 && (
        <Requests title="Requests you sent" requests={outgoing} onChange={overview.reload} />
      )}
    </>
  )

  return (
    <>
      {header}
      <div className="space-y-5">
        {overview.error && <LoadError message={overview.error} onRetry={overview.reload} />}
        {hasTabs && (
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
        )}

        {view === 'friends' && !friends.length && <div className="max-w-2xl space-y-5">{sidebar}</div>}
        {view === 'friends' && friends.length > 0 && (
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_300px] 2xl:grid-cols-[minmax(0,1fr)_360px]">
            <FriendList
              friends={friends}
              onChallenge={(f) => setDraft({ opponentId: f.id })}
              onChange={() => Promise.all([overview.reload(), challenges.reload()])}
            />
            <div className="space-y-5">{sidebar}</div>
          </div>
        )}

        {view === 'leaderboard' && <Leaderboard />}

        {view === 'challenges' && challenges.error && (
          <LoadError message={challenges.error} onRetry={challenges.reload} />
        )}
        {view === 'challenges' && !challenges.data && !challenges.error && <RowSkeletons />}
        {view === 'challenges' && challenges.data && (
          <Suspense fallback={<RowSkeletons />}>
            <Challenges
              challenges={challenges.data}
              onChange={challenges.reload}
              onNew={friends.length ? () => setDraft({}) : undefined}
            />
          </Suspense>
        )}
      </div>

      {draft && friends.length > 0 && (
        <Suspense fallback={null}>
          <ChallengeModal
            {...draft}
            friends={friends}
            onClose={() => {
              setDraft(null)
              showTab(tab)
            }}
            onSent={() => {
              setDraft(null)
              showTab('challenges')
              void challenges.reload()
            }}
          />
        </Suspense>
      )}
    </>
  )
}
