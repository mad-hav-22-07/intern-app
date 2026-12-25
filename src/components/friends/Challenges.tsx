import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { ExamPaper } from '@shared/contracts/exams'
import type { Challenge } from '@shared/contracts/friends'
import { keptRound } from '@/components/exam/endedRounds'
import { Button, buttonClass } from '@/components/ui/Button'
import { EmptyState, SectionTitle } from '@/components/ui/Page'
import { Table, Td, Th } from '@/components/ui/Table'
import { useApp } from '@/context/AppContext'
import { api } from '@/lib/api'
import { stageOf, startWhen, statusLine } from './challengeState'
import { findPaper, scoreLine, titleOf } from './papers'
import { PersonName } from './PersonName'
import { ActionError, LoadError, RowSkeletons } from './Status'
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
  const { rollNo } = useApp().profile
  const { busy, error, run } = useAction(onChange)
  const papers = useApi<ExamPaper[]>('/exams')

  if (!challenges.length) {
    return (
      <EmptyState
        title="No challenges yet"
        sub="Pick a friend, a mock exam and when it starts. You both take the same paper, and see each other’s score once you’ve both finished."
        action={onNew && <Button onClick={onNew}>Pick a friend and a paper</Button>}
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
    if (c.mine) {
      return (
        <Link
          to={`/attempts/${c.id}`}
          aria-label={`Review your attempt at ${titleOf(findPaper(exams, c.examId))} with ${c.opponent.name}`}
          className={buttonClass('secondary', 'sm')}
        >
          Review
        </Link>
      )
    }
    if (keptRound(rollNo, c.id)) {
      return <Link to={`/attempts/${c.id}`} className={buttonClass('secondary', 'sm')}>Open your round</Link>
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

  return (
    <div className="space-y-10">
      <ActionError message={error} />
      {open.length > 0 && (
        <ChallengeTable title="Open" outcome="Status" rows={open} exams={exams} now={now} actions={actions} />
      )}
      {past.length > 0 && (
        <ChallengeTable title="Past" rows={past} exams={exams} now={now} actions={actions} />
      )}
    </div>
  )
}

export function ChallengeTable({
  title,
  rows,
  exams,
  now,
  actions,
  oneFriend,
  outcome = 'Result',
}: {
  title: string
  rows: Challenge[]
  exams: ExamPaper[]
  now: number
  actions?: (c: Challenge) => ReactNode
  /** Leaves out who each challenge is with. */
  oneFriend?: boolean
  /** Heads the column that says how each one stands or ended. */
  outcome?: string
}) {
  const { rollNo } = useApp().profile
  return (
    <section>
      <SectionTitle>{title}</SectionTitle>
      <Table>
        <thead>
          <tr>
            {!oneFriend && <Th className="w-[25%]">With</Th>}
            <Th>Paper</Th>
            <Th className="w-48">Start time</Th>
            <Th className={oneFriend ? 'w-[44%]' : 'w-[26%]'}>{outcome}</Th>
            {actions && <Th className="w-40"><span className="sr-only">Actions</span></Th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.id}>
              {!oneFriend && <Td><PersonName person={c.opponent} linked /></Td>}
              <Td className="wrap-anywhere">{titleOf(findPaper(exams, c.examId))}</Td>
              <Td className="wrap-anywhere tabular-nums text-muted first-letter:uppercase">{startWhen(c, now)}</Td>
              <Td>
                <p className="wrap-anywhere">{statusLine(c, now)}</p>
                {c.mine && (
                  <p className="text-xs tabular-nums text-muted">You: {scoreLine(c.examId, c.mine)}</p>
                )}
                {!c.mine && keptRound(rollNo, c.id) && (
                  <p className="text-xs text-muted">You: ended, score not sent yet</p>
                )}
                {c.theirs && (
                  <p className="text-xs tabular-nums text-muted">Them: {scoreLine(c.examId, c.theirs)}</p>
                )}
              </Td>
              {actions && <Td className="whitespace-nowrap text-right">{actions(c)}</Td>}
            </tr>
          ))}
        </tbody>
      </Table>
    </section>
  )
}
