import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { ExamPaper } from '@shared/contracts/exams'
import type { Challenge } from '@shared/contracts/friends'
import { keptRound } from '@/components/exam/endedRounds'
import { isOver, openPaper } from '@/components/exam/unsent'
import { Button, buttonClass } from '@/components/ui/Button'
import { EmptyState, SectionTitle } from '@/components/ui/Page'
import { Table, Td, Th } from '@/components/ui/Table'
import { useApp } from '@/context/AppContext'
import { useChallenges, useNow } from '@/context/ChallengesContext'
import { keepFocus } from '@/lib/keepFocus'
import { dayAndTime, stageOf, statusLine, timeLeft, timeLimit } from './challengeState'
import { findPaper, minutesOf, scoreLine, titleOf } from './papers'
import { PersonName } from './PersonName'
import { ActionError, LoadError, RowSkeletons } from './Status'
import { useAction, useApi } from './useApi'

/** Loaded on demand: naming a paper needs every coding problem's data. */
export default function Challenges({
  challenges,
  onNew,
}: {
  challenges: Challenge[]
  onNew?: () => void
}) {
  const now = useNow()
  const { rollNo } = useApp().profile
  const { answer } = useChallenges()
  const { busy, error, run } = useAction(async () => {})
  const papers = useApi<ExamPaper[]>('/exams')

  if (!challenges.length) {
    return (
      <EmptyState
        title="No challenges yet"
        sub="Pick a friend and a mock exam. You both take the same paper, and see each other’s score once you’ve both finished."
        action={onNew && <Button onClick={onNew}>Pick a friend and a paper</Button>}
      />
    )
  }

  const exams = papers.data
  if (!exams) {
    return papers.error ? <LoadError message={papers.error} onRetry={papers.reload} /> : <RowSkeletons />
  }

  const reply = (c: Challenge, verb: 'accept' | 'decline') => {
    keepFocus()
    void run(c.id, () => answer(c, verb))
  }

  const actions = (c: Challenge) => {
    const stage = stageOf(c, now)
    if (stage === 'answer') {
      return (
        <>
          <Button size="sm" disabled={busy !== null} onClick={() => reply(c, 'accept')}>Accept</Button>
          <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => reply(c, 'decline')}>Decline</Button>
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
    const underWay = openPaper(rollNo, c.id)
    if (underWay) {
      const label = isOver(underWay) ? 'Send your answers' : 'Carry on'
      return (
        <Link
          to={`/mock-exam?challenge=${c.id}`}
          aria-label={`${label}: ${underWay.paper.title} with ${c.opponent.name}`}
          className={buttonClass('secondary', 'sm')}
        >
          {label}
        </Link>
      )
    }
    const isOpen = stage === 'ready' || stage === 'upcoming' || stage === 'sent'
    return isOpen && findPaper(exams, c.examId) && (
      <Link
        to={`/mock-exam?challenge=${c.id}`}
        aria-label={`${stage === 'ready' ? 'Take the paper' : 'Go to start page'}: ${titleOf(findPaper(exams, c.examId))} with ${c.opponent.name}`}
        className={buttonClass('secondary', 'sm')}
      >
        {stage === 'ready' ? 'Take the paper' : 'Go to start page'}
      </Link>
    )
  }

  // Those needing you, then what comes next, and last the past ones, latest first.
  const needsMe = (c: Challenge) => ['answer', 'ready'].includes(stageOf(c, now))
  const sorted = [...challenges].sort((a, b) => Date.parse(a.closesAt) - Date.parse(b.closesAt))
  const open = sorted
    .filter((c) => stageOf(c, now) !== 'past')
    .sort((a, b) => Number(needsMe(b)) - Number(needsMe(a)))
  const past = sorted.filter((c) => stageOf(c, now) === 'past').reverse()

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
  /** How long the paper takes, and afterwards when it was. */
  const paperNote = (c: Challenge) => {
    if (stageOf(c, now) === 'past') return c.startsAt && `Started ${dayAndTime(c.startsAt, now)}`
    const paper = findPaper(exams, c.examId)
    return paper && `${minutesOf(paper)} min`
  }
  return (
    <section>
      <SectionTitle>{title}</SectionTitle>
      <Table>
        <thead>
          <tr>
            {!oneFriend && <Th className="w-[27%]">With</Th>}
            <Th>Paper</Th>
            <Th className={oneFriend ? 'w-[48%]' : 'w-[33%]'}>{outcome}</Th>
            {actions && <Th className="w-40"><span className="sr-only">Actions</span></Th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.id}>
              {!oneFriend && <Td main><PersonName person={c.opponent} linked /></Td>}
              <Td main={oneFriend} label={oneFriend ? undefined : 'Paper'} className="max-sm:basis-full">
                <p className="wrap-anywhere">{titleOf(findPaper(exams, c.examId))}</p>
                <p className="text-xs tabular-nums text-muted">{paperNote(c)}</p>
              </Td>
              <Td label={outcome} className="tabular-nums max-sm:basis-full">
                <Standing challenge={c} now={now} />
                {c.mine && (
                  <p className="text-xs text-muted">You: {scoreLine(c.examId, c.mine)}</p>
                )}
                {c.theirs && (
                  <p className="text-xs text-muted">Them: {scoreLine(c.examId, c.theirs)}</p>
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

function Standing({ challenge: c, now }: { challenge: Challenge; now: number }) {
  const { rollNo } = useApp().profile
  const underWay = c.mine ? null : openPaper(rollNo, c.id)
  if (!c.mine && keptRound(rollNo, c.id)) return <p>Your score hasn’t been sent yet</p>
  if (underWay && isOver(underWay)) return <p>Your answers haven’t been sent yet</p>
  // This laptop's clock, not the server's: it is the one the paper runs on.
  const endsAt = underWay && new Date(underWay.startedAt + underWay.paper.minutes * 60_000).toISOString()
  return (
    <>
      <p className="wrap-anywhere">{endsAt ? 'Under way' : statusLine(c, now)}</p>
      <p className="text-xs text-muted">{endsAt ? `${timeLeft(endsAt, Date.now())} left` : timeLimit(c, now)}</p>
    </>
  )
}
