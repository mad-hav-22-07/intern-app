import { lazy, Suspense, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { uuid } from '@shared/contracts/common'
import { FRIEND_WEEKS, type FriendProfile } from '@shared/contracts/friends'
import { ActivityWall } from '@/components/account/StreakPanel'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { useApi } from '@/components/friends/useApi'
import { Button, buttonClass } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState, PageHeader, Skeleton } from '@/components/ui/Page'
import { useApp } from '@/context/AppContext'
import { ROLE_MAP } from '@/data/roles'

const ChallengeModal = lazy(() => import('@/components/friends/ChallengeModal'))
const FinishedChallenges = lazy(() => import('@/components/friends/FinishedChallenges'))

const COLUMNS = 'grid items-start gap-5 lg:grid-cols-[340px_minmax(0,1fr)]'

function Numbers({ streak, bestStreak, activity, weekCount, solved }: FriendProfile) {
  const rows: [string, string][] = [
    ['Last 7 days', `${weekCount} done`],
    ['Problems solved', String(solved)],
  ]
  return (
    <Card className="p-5">
      <p className="text-3xl font-semibold tabular-nums tracking-tight">
        {streak} <span className="text-base font-medium">day streak</span>
      </p>
      <p className="mt-1 text-xs text-muted">
        {bestStreak ? `Best ${bestStreak}.` : 'Nothing logged yet. Each day with something done fills in a square here.'}
      </p>
      {bestStreak > 0 && (
        <div className="mt-5">
          <ActivityWall activity={activity} weeksShown={FRIEND_WEEKS} />
        </div>
      )}
      <dl className="mt-5 divide-y divide-line border-t border-line text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3 py-2.5 last:pb-0">
            <dt className="text-muted">{label}</dt>
            <dd className="tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}

export default function FriendProfilePage() {
  const { userId = '' } = useParams()
  const { state } = useLocation()
  const navigate = useNavigate()
  const myId = useApp().profile.id
  // `/friends/leaderboard` and others are API routes too, so only ask for something that is an id.
  const isId = uuid.safeParse(userId).success
  const { data, stale, error, missing, reload } = useApi<FriendProfile>(isId ? `/friends/${userId}` : null)
  const [challenging, setChallenging] = useState(false)

  const back = (
    <Link
      to={`/friends${state?.list ?? ''}`}
      className="flex w-fit items-center gap-1.5 text-xs text-muted hover:text-ink"
    >
      <ArrowLeft className="size-3.5" /> Friends
    </Link>
  )

  if (!isId || missing) {
    return (
      <div className="space-y-5">
        {back}
        <EmptyState
          title="You're not friends with this student"
          sub="Only friends can open each other's pages. If you used to be friends, one of you has ended it. You can send a new request from Friends."
          action={<Link to="/friends" className={buttonClass()}>Go to Friends</Link>}
        />
      </div>
    )
  }
  if (!data || stale) {
    return (
      <div className="space-y-5">
        {back}
        {error ? (
          <LoadError message={error} onRetry={reload} />
        ) : (
          <div aria-label="Loading">
            <Skeleton className="h-7 w-56" />
            <Skeleton className="mb-6 mt-2 h-4 w-80" />
            <div className={COLUMNS}>
              <Skeleton className="h-96" />
              <Skeleton className="h-40" />
            </div>
          </div>
        )}
      </div>
    )
  }

  const { name, rollNo, branch, targetRoles, challenges } = data
  const isMe = data.id === myId
  // Until a student adds their name, it is their roll number.
  const details = [
    name !== rollNo && rollNo,
    branch,
    targetRoles.length > 0 && `Preparing for ${targetRoles.map((r) => ROLE_MAP[r].label).join(', ')}`,
  ]

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        {back}
        {isMe && (
          <p className="text-xs text-muted">
            This is what your friends see.{' '}
            <Link to="/profile" className="font-medium text-accent hover:underline">Edit your profile</Link>
          </p>
        )}
      </div>
      {error && <LoadError message={error} onRetry={reload} />}
      <PageHeader
        title={name}
        sub={details.filter(Boolean).join(' · ')}
        actions={!isMe && <Button variant="primary" onClick={() => setChallenging(true)}>Challenge</Button>}
      />
      <div className={COLUMNS}>
        <Numbers {...data} />
        {!isMe &&
          (challenges.length ? (
            <Suspense fallback={<RowSkeletons rows={2} />}>
              <FinishedChallenges challenges={challenges} />
            </Suspense>
          ) : (
            <EmptyState
              title="No finished challenges yet"
              sub={`Challenge ${name} to a mock exam. Once you've both taken it, your scores show here.`}
            />
          ))}
      </div>

      {challenging && (
        <Suspense fallback={null}>
          <ChallengeModal
            friends={[data]}
            onClose={() => setChallenging(false)}
            onSent={() => navigate('/friends?tab=challenges')}
          />
        </Suspense>
      )}
    </div>
  )
}
