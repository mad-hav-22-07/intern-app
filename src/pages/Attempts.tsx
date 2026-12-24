import { Link } from 'react-router-dom'
import { MAX_ATTEMPTS, type AttemptSummary } from '@shared/contracts/attempts'
import { dayAndTime } from '@/components/friends/challengeState'
import { duration, findPaper, titleOf } from '@/components/friends/papers'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { TD, TH } from '@/components/friends/table'
import { useApi } from '@/components/friends/useApi'
import { NoRole } from '@/components/study/NoRole'
import { buttonClass } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState, PageHeader, SectionTitle } from '@/components/ui/Page'
import { useApp } from '@/context/AppContext'
import { useRole } from '@/context/useRole'
import { ROLE_MAP, type Role, type RoleId } from '@/data/roles'

type Row = AttemptSummary & { title: string; role: RoleId | null }

/** An old coding round has no title or role of its own, so both come from the round if it still exists. */
function toRow(a: AttemptSummary): Row {
  const paper = findPaper([], a.paperId)
  return {
    ...a,
    title: a.title ?? titleOf(paper),
    role: a.role ?? (paper?.kind === 'coding' ? paper.round.role : null),
  }
}

export default function Attempts() {
  const { role } = useRole()
  const { data, error, reload } = useApi<AttemptSummary[]>('/attempts')
  if (!role) return <NoRole title="My attempts" />

  return (
    <>
      <PageHeader
        title="My attempts"
        sub={`The ${role.label} papers and coding rounds you have finished. Only you can see them.`}
      />
      {error && <LoadError message={error} onRetry={reload} />}
      {data ? <Lists role={role} rows={data.map(toRow)} /> : !error && <RowSkeletons />}
    </>
  )
}

function Lists({ role, rows }: { role: Role; rows: Row[] }) {
  const { targetRoles } = useApp().profile
  const mine = rows.filter((r) => r.role === role.id)
  // A friend can challenge you to a paper for a role you don't have, and no switch would bring it up.
  const others = rows.filter((r) => r.role !== role.id && !(r.role && targetRoles.includes(r.role)))
  const elsewhere = targetRoles.find((id) => id !== role.id && rows.some((r) => r.role === id))

  return (
    <div className="space-y-10">
      {mine.length ? (
        <AttemptTable rows={mine} />
      ) : (
        <EmptyState
          title={`No finished papers for ${role.label} yet`}
          sub="Once you finish a mock exam, you can come back here to see the questions, what you answered and why."
          action={
            <div className="flex justify-center gap-2">
              <Link to="/mock-exam" className={buttonClass('primary')}>Go to Mock exams</Link>
              {elsewhere && (
                <Link to={`/attempts?role=${elsewhere}`} className={buttonClass()}>
                  See the ones for {ROLE_MAP[elsewhere].label}
                </Link>
              )}
            </div>
          }
        />
      )}
      {others.length > 0 && (
        <section>
          <SectionTitle>For roles you aren’t preparing for</SectionTitle>
          <AttemptTable rows={others} showRole />
        </section>
      )}
      {rows.length >= MAX_ATTEMPTS && (
        <p className="text-xs text-muted">Only your latest {MAX_ATTEMPTS} are kept, for all your roles together.</p>
      )}
    </div>
  )
}

function AttemptTable({ rows, showRole }: { rows: Row[]; showRole?: boolean }) {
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
          {rows.map((a) => {
            const finished = dayAndTime(a.finishedAt, Date.now())
            const detail = [showRole && a.role && ROLE_MAP[a.role].label, a.opponent && `Challenge with ${a.opponent}`]
            return (
              <tr key={a.id}>
                <td className={`${TD} text-sm`}>
                  <p className="truncate font-medium" title={a.title}>{a.title}</p>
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
                    aria-label={`Review ${a.title}, finished ${finished}`}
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
