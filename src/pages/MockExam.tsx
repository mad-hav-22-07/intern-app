import { useState, type ReactNode } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import type { AttemptSummary } from '@shared/contracts/attempts'
import type { ExamPaper } from '@shared/contracts/exams'
import type { Challenge } from '@shared/contracts/friends'
import { BackToList } from '@/components/exam/BackToList'
import { CodingRound } from '@/components/exam/CodingRound'
import { isJudged, keptRound, keptRounds } from '@/components/exam/endedRounds'
import { McqPaper } from '@/components/exam/McqPaper'
import { isOver, openPaper, unsent } from '@/components/exam/unsent'
import { ChallengeLobby } from '@/components/friends/ChallengeLobby'
import { findPaper, ROUNDS, type Paper } from '@/components/friends/papers'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { useApi } from '@/components/friends/useApi'
import { NoRole } from '@/components/study/NoRole'
import { AdviceList } from '@/components/ui/AdviceList'
import { buttonClass } from '@/components/ui/Button'
import { EmptyState, Missing, PageHeader, Skeleton } from '@/components/ui/Page'
import { useApp } from '@/context/AppContext'
import { useRole } from '@/context/useRole'
import { TEST_ADVICE } from '@/data/advice'
import { PROBLEM_MAP } from '@/data/coding'
import { BORROWED_PAPERS } from '@/data/examTemplates'
import { ROLE_MAP, type Role } from '@/data/roles'
import { phoneToTop } from '@/hooks/useWide'

/** The list, one paper (`?paper=`), or a friend's challenge (`?challenge=`), which opens whatever the role. */
export default function MockExam() {
  const [params] = useSearchParams()
  const { role } = useRole()
  const challengeId = params.get('challenge')
  const paperId = params.get('paper')
  if (challengeId) return <ChallengePaper key={challengeId} id={challengeId} />
  if (paperId) return <OnePaper key={paperId} id={paperId} />
  return role ? <PaperList role={role} /> : <NoRole title="Mock exams" />
}

function ChallengePaper({ id }: { id: string }) {
  const { rollNo } = useApp().profile
  const [started, setStarted] = useState<{ challenge: Challenge; paper: Paper } | null>(() => {
    const open = openPaper(rollNo, id)
    return open?.challenge ? { challenge: open.challenge, paper: { kind: 'mcq', exam: open.paper } } : null
  })
  const [isEnded] = useState(() => keptRound(rollNo, id) !== null)
  if (isEnded) return <Navigate to={`/attempts/${id}`} replace />
  if (!started) {
    const start = (challenge: Challenge, paper: Paper) => {
      setStarted({ challenge, paper })
      phoneToTop()
    }
    return <ChallengeLobby id={id} onStart={start} />
  }
  return <Sitting {...started} />
}

function OnePaper({ id }: { id: string }) {
  const { data: exams, error, reload } = useApi<ExamPaper[]>('/exams')
  const paper = findPaper(exams ?? [], id)
  if (paper) return <Sitting paper={paper} />
  return (
    <>
      <BackToList inChallenge={false} />
      {exams ? (
        <Missing
          title="This paper isn’t on the site"
          sub="It may have been taken off since."
          to="/mock-exam"
          action="Go to Mock exams"
        />
      ) : error ? (
        <LoadError message={error} onRetry={reload} />
      ) : (
        <RowSkeletons />
      )}
    </>
  )
}

function Sitting({ paper, challenge }: { paper: Paper; challenge?: Challenge }) {
  return paper.kind === 'mcq' ? (
    <McqPaper paper={paper.exam} challenge={challenge} />
  ) : (
    <CodingRound round={paper.round} challenge={challenge} />
  )
}

const infoOf = (paper: Paper) => (paper.kind === 'mcq' ? paper.exam : paper.round)

/** What is in it, under its name. The heading beside a coding round already says how hard it is. */
function contentsOf(paper: Paper, borrowed: boolean) {
  const from = borrowed && `From ${ROLE_MAP[infoOf(paper).role].label}`
  const what =
    paper.kind === 'mcq'
      ? [`${paper.exam.questionCount} questions`, paper.exam.difficulty]
      : [borrowed && 'coding', paper.round.problemIds.map((id) => PROBLEM_MAP[id].title).join(', ')]
  return [from, ...what].filter(Boolean).join(' · ')
}

function PaperRow({ paper, last, borrowed }: { paper: Paper; last?: AttemptSummary; borrowed: boolean }) {
  const { rollNo } = useApp().profile
  const { id, title, minutes } = infoOf(paper)
  const open = paper.kind === 'mcq' ? openPaper(rollNo, id) : null
  const isUnsent = paper.kind === 'mcq' && (unsent(rollNo, id) !== null || (open !== null && isOver(open)))
  const kept = keptRounds(rollNo).find((r) => !r.challenge && r.round.id === id)
  const missing = kept && isJudged(kept) ? 'Not sent yet' : 'Not judged yet'

  return (
    <li className="stack-row flex items-center gap-4 py-3.5 first:pt-0">
      <div className="stack-main min-w-0 flex-1">
        <p className="text-sm font-medium">{title}</p>
        <p className="mt-0.5 text-xs text-muted">{contentsOf(paper, borrowed)}</p>
      </div>
      {/* Fixed widths, so these line up all the way down the page. */}
      <span className="w-16 shrink-0 text-xs max-sm:w-auto tabular-nums text-muted">{minutes} min</span>
      <span className="w-28 shrink-0 text-xs tabular-nums max-sm:w-auto max-sm:empty:hidden">
        {kept ? (
          <Link to={`/attempts/${kept.id}`} aria-label={`${missing}: open your last try at ${title}`} className="link tap">
            {missing}
          </Link>
        ) : last && (
          <Link to={`/attempts/${last.id}`} aria-label={`Review your last try at ${title}, ${last.score} of ${last.total}`} className="link tap">
            Last try {last.score}/{last.total}
          </Link>
        )}
      </span>
      <span className="flex w-44 shrink-0 justify-end gap-3 max-sm:ml-auto max-sm:w-auto max-sm:gap-1">
        {isUnsent ? (
          <Link to={`?paper=${id}`} aria-label={`Send your answers: ${title}`} className={buttonClass('primary', 'sm')}>
            Send your answers
          </Link>
        ) : open ? (
          <Link to={`?paper=${id}`} aria-label={`Carry on: ${title}`} className={buttonClass('primary', 'sm')}>
            Carry on
          </Link>
        ) : (
          <>
            <Link
              to={`/friends?tab=challenges&paper=${id}`}
              aria-label={`Challenge a friend to ${title}`}
              className={buttonClass('ghost', 'sm')}
            >
              With a friend
            </Link>
            <Link to={`?paper=${id}`} aria-label={`Start: ${title}`} className={buttonClass('secondary', 'sm')}>
              Start
            </Link>
          </>
        )}
      </span>
    </li>
  )
}

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-x-10 border-t border-line py-7">
      <div className="self-start max-lg:mb-4 lg:sticky lg:top-7">
        <h2 className="text-base font-semibold text-balance">{title}</h2>
        {note && <p className="mt-0.5 text-xs tabular-nums text-muted">{note}</p>}
      </div>
      {children}
    </section>
  )
}

/** As high as the rows that come in its place, so nothing below moves down. */
function RowsToCome({ rows }: { rows: number }) {
  return (
    <div className="space-y-7" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-11 last:mb-3.5 max-sm:h-23" />
      ))}
    </div>
  )
}

/** Keeps the line of a note that is still to come. */
const NO_NOTE = '\u00a0'

function PaperList({ role }: { role: Role }) {
  const { data: exams, error, reload } = useApi<ExamPaper[]>('/exams')
  // Newest first.
  const attempts = useApi<AttemptSummary[]>('/attempts')
  const lastTry = (id: string) => attempts.data?.find((a) => a.paperId === id)

  const mcqs = exams?.filter((e) => e.role === role.id).map((exam): Paper => ({ kind: 'mcq', exam }))
  const rounds = ROUNDS.filter((r) => r.role === role.id).sort((a, b) => a.minutes - b.minutes)
  const levels = (['Easy', 'Medium', 'Hard'] as const).map((level) => ({
    title: `${level} coding rounds`,
    papers: rounds.filter((r) => r.difficulty === level).map((round): Paper => ({ kind: 'coding', round })),
  }))
  const borrowedIds = BORROWED_PAPERS[role.id] ?? []
  const borrowed = exams ? borrowedIds.map((id) => findPaper(exams, id)).filter((p) => p !== undefined) : []

  const group = (title: string, papers: Paper[], isBorrowed = false) => {
    if (!papers.length) return null
    const taken = papers.filter((p) => lastTry(infoOf(p).id)).length
    return (
      <Group key={title} title={title} note={attempts.data ? `${taken} of ${papers.length} taken` : NO_NOTE}>
        <ul className="divide-y divide-line-soft">
          {papers.map((p) => (
            <PaperRow key={infoOf(p).id} paper={p} last={lastTry(infoOf(p).id)} borrowed={isBorrowed} />
          ))}
        </ul>
      </Group>
    )
  }

  return (
    <>
      <PageHeader
        title="Mock exams"
        sub={`Timed papers for ${role.label}. Every one you finish can be opened again in My attempts.`}
      />
      {exams && attempts.error && !attempts.data && (
        <div className="mb-8">
          <LoadError message={`Your last scores aren’t here. ${attempts.error}`} onRetry={attempts.reload} />
        </div>
      )}
      {exams ? (
        group('Multiple choice', mcqs!)
      ) : (
        <Group title="Multiple choice" note={NO_NOTE}>
          {/* Only Quant has two. */}
          {error ? <LoadError message={error} onRetry={reload} /> : <RowsToCome rows={role.id === 'quant' ? 2 : 1} />}
        </Group>
      )}
      {levels.map(({ title, papers }) => group(title, papers))}
      {exams && !mcqs!.length && !rounds.length && (
        <EmptyState
          title={`No papers for ${role.label} yet`}
          sub="Practice has problems and cases you can do without a clock."
          action={<Link to="/practice" className={buttonClass('primary')}>Go to Practice</Link>}
          className="mb-8"
        />
      )}
      {!exams && !error && borrowedIds.length > 0 && (
        <Group title="Borrowed from other roles" note={NO_NOTE}>
          <RowsToCome rows={borrowedIds.length} />
        </Group>
      )}
      {group('Borrowed from other roles', borrowed, true)}
      <Group title="Before an online test">
        <AdviceList items={TEST_ADVICE} />
      </Group>
    </>
  )
}
