import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { MAX_ATTEMPTS, type AttemptSummary } from '@shared/contracts/attempts'
import { dayAndTime } from '@/components/friends/challengeState'
import { duration, findPaper, titleOf } from '@/components/friends/papers'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { useApi } from '@/components/friends/useApi'
import { NoRole } from '@/components/study/NoRole'
import { buttonClass } from '@/components/ui/Button'
import { EmptyState, PageHeader } from '@/components/ui/Page'
import { Table, Td, Th } from '@/components/ui/Table'
import { useRole } from '@/context/useRole'
import { ROLES, type Role, type RoleId } from '@/data/roles'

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
  // One whose paper we can't name has no role, and is listed whichever is chosen.
  const here = rows.filter((r) => !r.role || r.role === role.id)
  const elsewhere = ROLES.map(({ id, label }) => ({ id, label, count: rows.filter((r) => r.role === id).length })).filter(
    (r) => r.count && r.id !== role.id,
  )

  return (
    <>
      {elsewhere.length > 0 && (
        <p className="mb-8 text-sm">
          For other roles you have finished{' '}
          {elsewhere.map(({ id, label, count }, i) => (
            <Fragment key={id}>
              {i > 0 && (i === elsewhere.length - 1 ? ' and ' : ', ')}
              <Link to={`/attempts?role=${id}`} className="link">
                {count} for {label}
              </Link>
            </Fragment>
          ))}
          .
        </p>
      )}
      {here.length ? (
        <AttemptTable rows={here} />
      ) : (
        <EmptyState
          title={`No finished papers for ${role.label} yet`}
          sub="Once you finish a mock exam, you can come back here to see the questions, what you answered and why."
          action={<Link to="/mock-exam" className={buttonClass('primary')}>Go to Mock exams</Link>}
        />
      )}
      {rows.length >= MAX_ATTEMPTS && (
        <p className="mt-6 text-xs text-muted">Only your latest {MAX_ATTEMPTS} are kept, for all your roles together.</p>
      )}
    </>
  )
}

function AttemptTable({ rows }: { rows: Row[] }) {
  return (
    <Table>
      <thead>
        <tr>
          <Th>Paper</Th>
          <Th className="w-52">Finished</Th>
          <Th className="w-44">Score</Th>
          <Th className="w-32">Time taken</Th>
          <Th className="w-20"><span className="sr-only">Review</span></Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((a) => {
          const finished = dayAndTime(a.finishedAt, Date.now())
          return (
            <tr key={a.id}>
              <Td>
                <p className="truncate font-medium" title={a.title}>{a.title}</p>
                {a.opponent && <p className="truncate text-xs text-muted">Challenge with {a.opponent}</p>}
              </Td>
              <Td className="tabular-nums text-muted first-letter:uppercase">{finished}</Td>
              <Td className="tabular-nums">
                {a.score}/{a.total} {a.kind === 'coding' ? 'test cases' : 'questions'}
              </Td>
              <Td className="tabular-nums text-muted">{duration(a.durationSecs)}</Td>
              <Td className="text-right">
                <Link
                  to={`/attempts/${a.id}`}
                  aria-label={`Review ${a.title}, finished ${finished}`}
                  className={buttonClass('secondary', 'sm')}
                >
                  Review
                </Link>
              </Td>
            </tr>
          )
        })}
      </tbody>
    </Table>
  )
}
