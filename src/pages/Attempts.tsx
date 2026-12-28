import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { MAX_ATTEMPTS, type AttemptSummary } from '@shared/contracts/attempts'
import { isJudged, keptRounds, submissionOf } from '@/components/exam/endedRounds'
import { dayAndTime } from '@/components/friends/challengeState'
import { duration, findPaper, titleOf } from '@/components/friends/papers'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { useApi } from '@/components/friends/useApi'
import { NoRole } from '@/components/study/NoRole'
import { buttonClass } from '@/components/ui/Button'
import { EmptyState, PageHeader } from '@/components/ui/Page'
import { Table, Td, Th } from '@/components/ui/Table'
import { useApp } from '@/context/AppContext'
import { useRole } from '@/context/useRole'
import { ROLES, type Role, type RoleId } from '@/data/roles'

type Row = Pick<AttemptSummary, 'id' | 'finishedAt' | 'durationSecs' | 'opponent'> & {
  title: string
  role: RoleId | null
  score: string
  /** Only in this browser: the judge or the server hasn't answered. */
  isKept?: boolean
}

/** An old coding round has no title or role of its own, so both come from the round if it still exists. */
function toRow(a: AttemptSummary): Row {
  const paper = findPaper([], a.paperId)
  return {
    ...a,
    score: `${a.score}/${a.total} ${a.kind === 'coding' ? 'test cases' : 'questions'}`,
    title: a.title ?? titleOf(paper),
    role: a.role ?? (paper?.kind === 'coding' ? paper.round.role : null),
  }
}

const rowsKept = (rollNo: string): Row[] =>
  keptRounds(rollNo).map((r) => ({
    ...submissionOf(r),
    finishedAt: new Date(r.endedAt).toISOString(),
    opponent: r.challenge?.opponent.name ?? null,
    score: isJudged(r) ? 'Not sent yet' : 'Not judged yet',
    isKept: true,
  }))

export default function Attempts() {
  const { rollNo } = useApp().profile
  const { role } = useRole()
  const { data, error, reload } = useApi<AttemptSummary[]>('/attempts')
  if (!role) return <NoRole title="My attempts" />
  const kept = rowsKept(rollNo)
  const keptHere = kept.filter((row) => row.role === role.id)
  // The browser's copy can outlive its use, if the server's answer was lost on the way back.
  const saved = data?.map(toRow).filter((row) => !kept.some((k) => k.id === row.id))

  return (
    <>
      <PageHeader
        title="My attempts"
        sub={`The ${role.label} papers and coding rounds you have finished. Only you can see them.`}
      />
      {error && <LoadError message={error} onRetry={reload} />}
      {saved ? (
        <Lists role={role} rows={[...kept, ...saved]} isFull={data!.length >= MAX_ATTEMPTS} />
      ) : error ? (
        keptHere.length > 0 && <div className="mt-8"><AttemptTable rows={keptHere} /></div>
      ) : (
        <RowSkeletons />
      )}
    </>
  )
}

function Lists({ role, rows, isFull }: { role: Role; rows: Row[]; isFull: boolean }) {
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
      {isFull && (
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
              <Td main>
                <p className="truncate font-medium" title={a.title}>{a.title}</p>
                {a.opponent && (
                  <p className="wrap-anywhere text-xs text-muted lg:truncate" title={a.opponent}>
                    Challenge with {a.opponent}
                  </p>
                )}
              </Td>
              <Td label="Finished" className="tabular-nums text-muted first-letter:uppercase">{finished}</Td>
              <Td label="Score" className="tabular-nums">
                {a.score}
                {a.isKept && <p className="text-xs text-muted">In this browser only</p>}
              </Td>
              <Td label="Time taken" className="tabular-nums text-muted">{duration(a.durationSecs)}</Td>
              <Td className="text-right">
                <Link
                  to={`/attempts/${a.id}`}
                  aria-label={`${a.isKept ? 'Open' : 'Review'} ${a.title}, finished ${finished}`}
                  className={buttonClass('secondary', 'sm')}
                >
                  {a.isKept ? 'Open' : 'Review'}
                </Link>
              </Td>
            </tr>
          )
        })}
      </tbody>
    </Table>
  )
}
