import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import type { ExamPaper } from '@shared/contracts/exams'
import type { Challenge } from '@shared/contracts/friends'
import { Button } from '@/components/ui/Button'
import { Card, CardHead } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/Page'
import { api } from '@/lib/api'
import { dayAndTime, stageOf, statusLine } from './challengeState'
import { findPaper, scoreLine, type Paper } from './papers'
import { PersonName } from './PersonName'
import { ActionError, LoadError, RowSkeletons } from './Status'
import { TD, TH } from './table'
import { useAction, useApi, useNow } from './useApi'

/** Loaded on demand: naming a paper needs every coding problem's data. */
export default function Challenges({
  challenges,
  onChange,
  onNew,
}: {
  challenges: Challenge[]
  onChange: () => Promise<unknown>
  onNew?: () => void
}) {
  const now = useNow()
  const navigate = useNavigate()
  const { busy, error, run } = useAction(onChange)
  const papers = useApi<ExamPaper[]>('/exams')

  if (!challenges.length) {
    return (
      <EmptyState
        title="No challenges yet"
        sub="Pick a friend, a mock exam and a start time. You both take the same paper, and see each other's score once you've both finished."
        action={onNew && <Button variant="primary" onClick={onNew}>Challenge a friend</Button>}
      />
    )
  }

  const exams = papers.data
  if (!exams) {
    return papers.error ? <LoadError message={papers.error} onRetry={papers.reload} /> : <RowSkeletons />
  }

  const answer = (c: Challenge, verb: 'accept' | 'decline') =>
    run(c.id, () => api.post(`/friends/challenges/${c.id}/${verb}`))

  const actions = (c: Challenge) => {
    const stage = stageOf(c, now)
    if (stage === 'answer') {
      return (
        <>
          <Button size="sm" disabled={busy !== null} onClick={() => answer(c, 'accept')}>Accept</Button>
          <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => answer(c, 'decline')}>Decline</Button>
        </>
      )
    }
    return (stage === 'ready' || stage === 'upcoming') && findPaper(exams, c.examId) && (
      <Button size="sm" disabled={stage === 'upcoming'} onClick={() => navigate(`/mock-exam?challenge=${c.id}`)}>
        Take the paper
      </Button>
    )
  }

  // The server sends the latest start first. Open ones go soonest first, after those needing you.
  const needsMe = (c: Challenge) => ['answer', 'ready'].includes(stageOf(c, now))
  const open = challenges
    .filter((c) => stageOf(c, now) !== 'past')
    .reverse()
    .sort((a, b) => Number(needsMe(b)) - Number(needsMe(a)))
  const past = challenges.filter((c) => stageOf(c, now) === 'past')
  const newButton = onNew && <Button size="sm" variant="primary" onClick={onNew}>Challenge a friend</Button>

  return (
    <div className="space-y-5">
      <ActionError message={error} />
      {open.length > 0 && (
        <ChallengeTable title="Open" headerAction={newButton} rows={open} exams={exams} now={now} actions={actions} />
      )}
      {past.length > 0 && (
        <ChallengeTable title="Past" headerAction={!open.length && newButton} rows={past} exams={exams} now={now} />
      )}
    </div>
  )
}

function titleOf(paper: Paper | undefined) {
  if (!paper) return 'A paper no longer on the site'
  return paper.kind === 'mcq' ? paper.exam.title : paper.round.title
}

export function ChallengeTable({
  title,
  headerAction,
  rows,
  exams,
  now,
  actions,
  oneFriend,
}: {
  title: string
  headerAction?: ReactNode
  rows: Challenge[]
  exams: ExamPaper[]
  now: number
  actions?: (c: Challenge) => ReactNode
  /** Leaves out who each challenge is with. */
  oneFriend?: boolean
}) {
  return (
    <Card>
      <CardHead title={title} action={headerAction} />
      <table className="mt-2 w-full table-fixed">
        <thead className="border-b border-line">
          <tr>
            {!oneFriend && <th className={`${TH} w-[21%]`}>With</th>}
            <th className={TH}>Paper</th>
            <th className={`${TH} w-40`}>Start time</th>
            <th className={`${TH} ${oneFriend ? 'w-[44%]' : 'w-[25%]'}`}>{actions ? 'Status' : 'Result'}</th>
            {actions && <th className="w-44"><span className="sr-only">Actions</span></th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((c) => (
            <tr key={c.id}>
              {!oneFriend && <td className={TD}><PersonName person={c.opponent} linked /></td>}
              <td className={`${TD} text-sm`}>{titleOf(findPaper(exams, c.examId))}</td>
              <td className={`${TD} text-sm tabular-nums text-muted first-letter:uppercase`}>{dayAndTime(c.startsAt, now)}</td>
              <td className={`${TD} text-sm`}>
                <p className="break-words">{statusLine(c, now)}</p>
                {c.mine && (
                  <p className="text-xs tabular-nums text-muted">You: {scoreLine(c.examId, c.mine)}</p>
                )}
                {c.theirs && (
                  <p className="text-xs tabular-nums text-muted">Them: {scoreLine(c.examId, c.theirs)}</p>
                )}
              </td>
              {actions && <td className={`${TD} whitespace-nowrap pl-0 text-right`}>{actions(c)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}
