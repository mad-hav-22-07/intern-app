import { Link } from 'react-router-dom'
import { MAX_ATTEMPTS, type AttemptSummary } from '@shared/contracts/attempts'
import { dayAndTime } from '@/components/friends/challengeState'
import { duration, findPaper, titleOf } from '@/components/friends/papers'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { TD, TH } from '@/components/friends/table'
import { useApi } from '@/components/friends/useApi'
import { buttonClass } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState, PageHeader } from '@/components/ui/Page'
import { ROLE_MAP } from '@/data/roles'

export default function Attempts() {
  const { data, error, reload } = useApi<AttemptSummary[]>('/attempts')
  return (
    <>
      <PageHeader
        title="My attempts"
        sub={`Mock papers and coding rounds you have finished. The latest ${MAX_ATTEMPTS} are kept, and only you can open them.`}
      />
      <div className="space-y-5">
        {error && <LoadError message={error} onRetry={reload} />}
        {!data && !error && <RowSkeletons />}
        {data?.length === 0 && (
          <EmptyState
            title="No finished papers yet"
            sub="Once you finish a mock exam, you can come back here to see the questions, what you answered and why."
            action={<Link to="/mock-exam" className={buttonClass('primary')}>Go to Mock exam</Link>}
          />
        )}
        {data && data.length > 0 && <AttemptTable attempts={data} />}
      </div>
    </>
  )
}

function AttemptTable({ attempts }: { attempts: AttemptSummary[] }) {
  return (
    <Card>
      <table className="w-full table-fixed">
        <thead className="border-b border-line">
          <tr>
            <th scope="col" className={TH}>Paper</th>
            <th scope="col" className={`${TH} w-52`}>Finished</th>
            <th scope="col" className={`${TH} w-44`}>Score</th>
            <th scope="col" className={`${TH} w-28`}>Time taken</th>
            <th scope="col" className="w-28"><span className="sr-only">Review</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {attempts.map((a) => {
            const round = findPaper([], a.paperId)
            const title = a.title ?? titleOf(round)
            const role = a.role ?? (round?.kind === 'coding' ? round.round.role : null)
            const finished = dayAndTime(a.finishedAt, Date.now())
            const detail = [role && ROLE_MAP[role].label, a.opponent && `Challenge with ${a.opponent}`]
            return (
              <tr key={a.id}>
                <td className={`${TD} text-sm`}>
                  <p className="truncate font-medium" title={title}>{title}</p>
                  <p className="truncate text-xs text-muted">{detail.filter(Boolean).join(' · ')}</p>
                </td>
                <td className={`${TD} text-sm tabular-nums text-muted first-letter:uppercase`}>{finished}</td>
                <td className={`${TD} text-sm tabular-nums`}>
                  {a.score}/{a.total} {a.kind === 'coding' ? 'test cases' : 'questions'}
                </td>
                <td className={`${TD} text-sm tabular-nums text-muted`}>{duration(a.durationSecs)}</td>
                <td className={`${TD} text-right`}>
                  <Link
                    to={`/attempts/${a.id}`}
                    aria-label={`Review ${title}, finished ${finished}`}
                    className={buttonClass('secondary', 'sm')}
                  >
                    Review
                  </Link>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </Card>
  )
}
