import { Link } from 'react-router-dom'
import { MAX_ATTEMPTS, type AttemptSummary } from '@shared/contracts/attempts'
import { dayAndTime } from '@/components/friends/challengeState'
import { duration, findPaper, titleOf } from '@/components/friends/papers'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { useApi } from '@/components/friends/useApi'
import { NoRole } from '@/components/study/NoRole'
import { buttonClass } from '@/components/ui/Button'
import { EmptyState, PageHeader, SectionTitle } from '@/components/ui/Page'
import { Table, Td, Th } from '@/components/ui/Table'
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
          const detail = [showRole && a.role && ROLE_MAP[a.role].label, a.opponent && `Challenge with ${a.opponent}`]
          return (
            <tr key={a.id}>
              <Td>
                <p className="truncate font-medium" title={a.title}>{a.title}</p>
                <p className="truncate text-xs text-muted">{detail.filter(Boolean).join(' · ')}</p>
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
