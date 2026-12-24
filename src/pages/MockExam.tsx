import { useState } from 'react'
import {
  FileCheck2,
  Clock,
  Users2,
  User,
  Play,
  Swords,
  Code2,
  Terminal,
  Maximize2,
} from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Tabs } from '@/components/ui/Tabs'
import { PageHeader, SectionTitle, EmptyState } from '@/components/ui/Page'
import { LANGS, PROBLEM_MAP, type CodingRound as Round } from '@/data/coding'
import { CodingRound } from '@/components/exam/CodingRound'
import { McqPaper } from '@/components/exam/McqPaper'
import { unsent } from '@/components/exam/unsent'
import { ChallengeLobby } from '@/components/friends/ChallengeLobby'
import { ROUNDS, type Paper } from '@/components/friends/papers'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { useApi } from '@/components/friends/useApi'
import { ROLE_MAP } from '@/data/roles'
import { useApp } from '@/context/AppContext'
import { cn } from '@/lib/cn'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import type { ExamPaper } from '@shared/contracts/exams'
import type { Challenge } from '@shared/contracts/friends'

export default function MockExam() {
  const [params] = useSearchParams()
  const challengeId = params.get('challenge')
  return challengeId ? <ChallengePaper key={challengeId} id={challengeId} /> : <ExamList />
}

function ChallengePaper({ id }: { id: string }) {
  const navigate = useNavigate()
  const [started, setStarted] = useState<{ challenge: Challenge; paper: Paper } | null>(null)
  const exit = () => navigate('/friends?tab=challenges')

  if (!started) return <ChallengeLobby id={id} onStart={(challenge, paper) => setStarted({ challenge, paper })} />
  const { challenge, paper } = started
  return paper.kind === 'mcq' ? (
    <McqPaper paper={paper.exam} challenge={challenge} onExit={exit} />
  ) : (
    <CodingRound round={paper.round} challenge={challenge} onExit={exit} />
  )
}

function ExamList() {
  const { profile } = useApp()
  const navigate = useNavigate()
  const [mode, setMode] = useState<'solo' | 'vs'>('solo')
  const [scope, setScope] = useState<'mine' | 'all'>('mine')
  const [active, setActive] = useState<ExamPaper | null>(null)
  const [coding, setCoding] = useState<Round | null>(null)
  const [tier, setTier] = useState<Round['difficulty'] | null>(null)

  const { data: exams, error, reload } = useApi<ExamPaper[]>('/exams')
  const forMe = exams?.filter((e) => profile.targetRoles.includes(e.role))
  const list = scope === 'mine' ? forMe : exams

  if (active) return <McqPaper paper={active} onExit={() => setActive(null)} />
  if (coding) return <CodingRound round={coding} onExit={() => setCoding(null)} />

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mock Exam"
        icon={<FileCheck2 className="size-5" />}
        preview
        sub="Timed MCQ papers and coding rounds. Take one alone, or challenge a friend to the same paper."
      />

      <Card className="border-accent/25">
        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
              <Code2 className="size-4" />
            </span>
            <div>
              <p className="text-[13px] font-semibold">Just want to practise?</p>
              <p className="mt-0.5 max-w-lg text-xs leading-relaxed text-muted">
                Every problem below is also open on its own, with the same editor and judge and no
                clock. Rounds are for pressure; practice is for learning them in the first place.
              </p>
            </div>
          </div>
          <Link to="/practice">
            <Button variant="secondary" size="sm">Open the problem list</Button>
          </Link>
        </div>
      </Card>

      <section>
        <SectionTitle
          right={
            <span className="text-[11px] text-muted">
              <Maximize2 className="mr-1 inline size-3" /> Fullscreen · live judge
            </span>
          }
        >
          Coding rounds
        </SectionTitle>

        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          {([null, 'Easy', 'Medium', 'Hard'] as const).map((t) => (
            <button
              key={t ?? 'all'}
              onClick={() => setTier(t)}
              className={cn(
                'rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors',
                tier === t
                  ? 'border-accent/50 bg-accent-soft text-accent'
                  : 'border-line bg-surface-2 text-muted hover:text-ink',
              )}
            >
              {t ?? 'All tiers'}
            </button>
          ))}
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {ROUNDS.filter((r) => scope === 'all' || profile.targetRoles.includes(r.role))
            .filter((r) => !tier || r.difficulty === tier)
            .map((r) => (
            <Card key={r.id} hover className="flex flex-col p-5">
              <div className="flex items-start justify-between gap-2">
                <Badge tone="accent">{ROLE_MAP[r.role].label}</Badge>
                <Badge tone={r.difficulty === 'Hard' ? 'danger' : r.difficulty === 'Medium' ? 'warn' : 'neutral'}>
                  {r.difficulty}
                </Badge>
              </div>
              <h3 className="mt-3 text-[15px] font-medium leading-snug">{r.title}</h3>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
                <span className="flex items-center gap-1"><Clock className="size-3.5" /> {r.minutes} min</span>
                <span>{r.problemIds.length} problem{r.problemIds.length > 1 ? 's' : ''}</span>
              </div>

              <div className="mb-4 mt-3 flex flex-wrap gap-1.5">
                {r.problemIds.map((id) => (
                  <Badge key={id} tone="outline">{PROBLEM_MAP[id]?.title ?? id}</Badge>
                ))}
              </div>

              <Button size="sm" variant="primary" className="mt-auto w-full" onClick={() => setCoding(r)}>
                <Code2 className="size-3.5" /> Start coding round
              </Button>
              <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[10px] text-muted">
                <Terminal className="size-3" />
                {LANGS.map((l) => l.label.split(' ')[0]).join(' · ')}
              </p>
            </Card>
          ))}
        </div>
      </section>

      <SectionTitle>Aptitude and MCQ papers</SectionTitle>

      <div className="grid gap-3 sm:grid-cols-2">
        <button onClick={() => setMode('solo')} className="text-left">
          <Card className={cn('h-full p-5 transition-colors', mode === 'solo' ? 'border-accent/55 bg-accent-soft' : 'hover:border-accent/30')}>
            <div className="flex items-start gap-3">
              <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', mode === 'solo' ? 'bg-accent text-accent-fg' : 'bg-surface-2 text-muted')}>
                <User className="size-4.5" />
              </span>
              <div>
                <p className={cn('text-sm font-semibold', mode === 'solo' && 'text-accent')}>Individual</p>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Each attempt draws new questions at random, so a few may come up again. You see your score
                  and the answers when you submit.
                </p>
              </div>
            </div>
          </Card>
        </button>

        <button onClick={() => setMode('vs')} className="text-left">
          <Card className={cn('h-full p-5 transition-colors', mode === 'vs' ? 'border-accent/55 bg-accent-soft' : 'hover:border-accent/30')}>
            <div className="flex items-start gap-3">
              <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', mode === 'vs' ? 'bg-accent text-accent-fg' : 'bg-surface-2 text-muted')}>
                <Users2 className="size-4.5" />
              </span>
              <div>
                <p className={cn('text-sm font-semibold', mode === 'vs' && 'text-accent')}>Against friends</p>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  You both get the same questions, and see each other's score once you've both finished.
                </p>
              </div>
            </div>
          </Card>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Tabs
          value={scope}
          onChange={setScope}
          items={[
            { value: 'mine', label: 'My profiles', count: forMe?.length },
            { value: 'all', label: 'All exams', count: exams?.length },
          ]}
        />
      </div>

      {!list ? (
        error ? <LoadError message={error} onRetry={reload} /> : <RowSkeletons />
      ) : list.length ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((e) => (
            <Card key={e.id} hover className="flex flex-col p-5">
              <div className="flex items-start justify-between gap-2">
                <Badge tone="accent">{ROLE_MAP[e.role].label}</Badge>
                <Badge tone={e.difficulty === 'Hard' ? 'danger' : e.difficulty === 'Medium' ? 'warn' : 'neutral'}>
                  {e.difficulty}
                </Badge>
              </div>
              <h3 className="mt-3 text-[15px] font-medium leading-snug">{e.title}</h3>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
                <span className="flex items-center gap-1"><Clock className="size-3.5" /> {e.minutes} min</span>
                <span>{e.questionCount} questions</span>
              </div>

              <div className="mt-4 flex gap-2">
                {mode === 'solo' ? (
                  <Button size="sm" variant="primary" className="flex-1" onClick={() => setActive(e)}>
                    {unsent(profile.rollNo, e.id) ? 'Send your answers' : <><Play className="size-3.5" /> Start</>}
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="primary"
                    className="flex-1"
                    onClick={() => navigate(`/friends?tab=challenges&paper=${e.id}`)}
                  >
                    <Swords className="size-3.5" /> Challenge a friend
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<FileCheck2 className="size-6" />}
          title="No exams for your profiles"
          sub="Switch to All exams, or add more target profiles."
          action={<Button variant="secondary" onClick={() => setScope('all')}>Show all exams</Button>}
        />
      )}
    </div>
  )
}
