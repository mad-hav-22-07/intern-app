import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import type { ExamPaper } from '@shared/contracts/exams'
import type { Challenge } from '@shared/contracts/friends'
import { CodingRound } from '@/components/exam/CodingRound'
import { McqPaper } from '@/components/exam/McqPaper'
import { unsent } from '@/components/exam/unsent'
import { ChallengeLobby } from '@/components/friends/ChallengeLobby'
import { ROUNDS, type Paper } from '@/components/friends/papers'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { useApi } from '@/components/friends/useApi'
import { AdviceList } from '@/components/ui/AdviceList'
import { Button, buttonClass } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Difficulty } from '@/components/ui/Difficulty'
import { EmptyState, PageHeader, SectionTitle } from '@/components/ui/Page'
import { Tabs } from '@/components/ui/Tabs'
import { useApp } from '@/context/AppContext'
import { TEST_ADVICE } from '@/data/advice'
import { PROBLEM_MAP } from '@/data/coding'
import type { BankDifficulty } from '@/data/questionBank'
import { ROLE_MAP, type RoleId } from '@/data/roles'

export default function MockExam() {
  const [params] = useSearchParams()
  const challengeId = params.get('challenge')
  return challengeId ? <ChallengePaper key={challengeId} id={challengeId} /> : <PaperList />
}

function ChallengePaper({ id }: { id: string }) {
  const navigate = useNavigate()
  const [started, setStarted] = useState<{ challenge: Challenge; paper: Paper } | null>(null)
  const exit = () => navigate('/friends?tab=challenges')

  if (!started) return <ChallengeLobby id={id} onStart={(challenge, paper) => setStarted({ challenge, paper })} />
  return <Sitting paper={started.paper} challenge={started.challenge} onExit={exit} />
}

function Sitting({ paper, ...rest }: { paper: Paper; challenge?: Challenge; onExit: () => void }) {
  return paper.kind === 'mcq' ? <McqPaper paper={paper.exam} {...rest} /> : <CodingRound round={paper.round} {...rest} />
}

type Mode = 'alone' | 'friend'

type Row = {
  id: string
  title: string
  detail?: string
  role: RoleId
  difficulty: BankDifficulty
  minutes: number
  size: string
  /** What the button says when the paper is taken alone. */
  action: string
  paper: Paper
}

function PaperTable({ rows, mode, onStart }: { rows: Row[]; mode: Mode; onStart: (paper: Paper) => void }) {
  return (
    <Card className="overflow-hidden">
      <table className="w-full table-fixed text-left text-sm">
        <thead className="bg-surface-2 text-2xs text-muted">
          <tr>
            <th scope="col" className="py-2 pl-4 font-medium">Name</th>
            <th scope="col" className="w-36 py-2 font-medium">Role</th>
            <th scope="col" className="w-24 py-2 font-medium">Difficulty</th>
            <th scope="col" className="w-24 py-2 font-medium">Time</th>
            <th scope="col" className="w-32 py-2 font-medium">Length</th>
            <th scope="col" className="w-44 py-2">
              <span className="sr-only">Start</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="h-14 border-t border-line">
              <td className="truncate py-2 pl-4 pr-6">
                <span className="font-medium">{r.title}</span>
                {r.detail && (
                  <span className="block truncate text-xs text-muted" title={r.detail}>
                    {r.detail}
                  </span>
                )}
              </td>
              <td className="truncate pr-4 text-xs text-muted">{ROLE_MAP[r.role].label}</td>
              <td><Difficulty level={r.difficulty} /></td>
              <td className="text-xs tabular-nums text-muted">{r.minutes} min</td>
              <td className="text-xs tabular-nums text-muted">{r.size}</td>
              <td className="pr-4 text-right">
                {mode === 'friend' ? (
                  <Link
                    to={`/friends?tab=challenges&paper=${r.id}`}
                    aria-label={`Challenge a friend to ${r.title}`}
                    className={buttonClass('secondary', 'sm')}
                  >
                    Challenge a friend
                  </Link>
                ) : (
                  <Button size="sm" aria-label={`${r.action}: ${r.title}`} onClick={() => onStart(r.paper)}>
                    {r.action}
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}

const CODING_ROWS: Row[] = ROUNDS.map((round) => ({
  ...round,
  detail: round.problemIds.map((id) => PROBLEM_MAP[id].title).join(', '),
  size: `${round.problemIds.length} ${round.problemIds.length === 1 ? 'problem' : 'problems'}`,
  action: 'Start',
  paper: { kind: 'coding', round },
}))

function PaperList() {
  const { profile } = useApp()
  const { data: exams, error, reload } = useApi<ExamPaper[]>('/exams')
  const [scope, setScope] = useState<'mine' | 'all'>(profile.targetRoles.length ? 'mine' : 'all')
  const [difficulty, setDifficulty] = useState<BankDifficulty | 'any'>('any')
  const [mode, setMode] = useState<Mode>('alone')
  const [active, setActive] = useState<Paper | null>(null)

  if (active) return <Sitting paper={active} onExit={() => setActive(null)} />

  const matches = (r: Row) =>
    (scope === 'all' || profile.targetRoles.includes(r.role)) && (difficulty === 'any' || r.difficulty === difficulty)
  const rounds = CODING_ROWS.filter(matches)
  const papers = exams
    ?.map((exam): Row => ({
      ...exam,
      size: `${exam.questionCount} questions`,
      action: unsent(profile.rollNo, exam.id) ? 'Send your answers' : 'Start',
      paper: { kind: 'mcq', exam },
    }))
    .filter(matches)
  const nothing = (what: string) => (
    <EmptyState
      title={`No ${what} ${difficulty === 'any' ? 'for your roles' : 'match these filters'}`}
      action={<Button onClick={() => { setScope('all'); setDifficulty('any') }}>Show all {what}</Button>}
    />
  )

  return (
    <>
      <PageHeader
        title="Mock exams"
        sub="Coding rounds and multiple-choice papers against the clock."
        actions={
          <Link to="/practice" className={buttonClass()}>
            Practise without a clock
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        {profile.targetRoles.length > 0 && (
          <Tabs
            label="Roles"
            value={scope}
            onChange={setScope}
            items={[
              { value: 'mine', label: 'My roles' },
              { value: 'all', label: 'All roles' },
            ]}
          />
        )}
        <Tabs
          label="Difficulty"
          value={difficulty}
          onChange={setDifficulty}
          items={[
            { value: 'any', label: 'Any difficulty' },
            { value: 'Easy', label: 'Easy' },
            { value: 'Medium', label: 'Medium' },
            { value: 'Hard', label: 'Hard' },
          ]}
        />
        <Tabs
          label="Alone or against a friend"
          value={mode}
          onChange={setMode}
          items={[
            { value: 'alone', label: 'Alone' },
            { value: 'friend', label: 'Against a friend' },
          ]}
        />
      </div>
      <p className="mb-6 mt-3 text-xs text-muted">
        {mode === 'alone'
          ? 'A multiple-choice paper has new questions each time. A coding round keeps the same problems.'
          : "You both get the same questions, and see each other's scores once you've both finished."}
      </p>

      <div className="space-y-8">
        <section>
          <SectionTitle>Coding rounds</SectionTitle>
          {rounds.length ? <PaperTable rows={rounds} mode={mode} onStart={setActive} /> : nothing('coding rounds')}
        </section>

        <section>
          <SectionTitle>Multiple-choice papers</SectionTitle>
          {!papers ? (
            error ? <LoadError message={error} onRetry={reload} /> : <RowSkeletons />
          ) : papers.length ? (
            <PaperTable rows={papers} mode={mode} onStart={setActive} />
          ) : (
            nothing('papers')
          )}
        </section>

        <AdviceList title="Before an online test" items={TEST_ADVICE} />
      </div>
    </>
  )
}
