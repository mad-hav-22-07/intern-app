import { useCallback, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { Before } from '@/components/interview/Before'
import { FixedProjectRound, FixedRound } from '@/components/interview/FixedRound'
import { Interview } from '@/components/interview/Interview'
import { ProjectQuestionList } from '@/components/interview/ProjectQuestionList'
import { Review } from '@/components/interview/Review'
import { NoRole } from '@/components/study/NoRole'
import { AdviceList } from '@/components/ui/AdviceList'
import { buttonClass } from '@/components/ui/Button'
import { BackLink, Missing, PageHeader, SectionTitle } from '@/components/ui/Page'
import { Tabs } from '@/components/ui/Tabs'
import { useRole } from '@/context/useRole'
import { INTERVIEW_ADVICE } from '@/data/advice'
import { ROUNDS } from '@/data/interviews'
import type { ProjectQuestion } from '@/data/projectQuestions'
import type { Role } from '@/data/roles'
import { useInterviews, useInterviewStatus, type Interview as Saved } from '@/hooks/useInterviews'
import { PROJECT_ROUND, slotsFor } from '@/lib/projectRound'

/** Has no interviewer: a clock and three sums, which the page marks. */
const SUMS = 'q-mental'
const projects = (role: Role) => ({ ...PROJECT_ROUND, count: slotsFor(role.id).length })
const fixedRounds = Object.values(ROUNDS).flat()
const roundOf = (id: string) => (id === PROJECT_ROUND.id ? PROJECT_ROUND : fixedRounds.find((r) => r.id === id))

export default function MockInterview() {
  const { role } = useRole()
  const [params, setParams] = useSearchParams()
  const { interviews } = useInterviews()
  /** Every project question shown since the page opened, so the next fixed round asks others. */
  const [asked, setAsked] = useState<ProjectQuestion[]>([])
  const onAsk = useCallback((script: ProjectQuestion[]) => setAsked((prev) => [...prev, ...script]), [])

  if (!role) return <NoRole title="Mock interviews" />

  const interviewId = params.get('interview')
  if (interviewId) {
    const interview = interviews.find((one) => one.id === interviewId)
    const round = interview && roundOf(interview.roundId)
    if (!round) {
      return (
        <>
          <BackLink to="/mock-interview">Mock interviews</BackLink>
          <Missing
            title="This interview isn’t in this browser"
            sub="Interviews and their reviews stay in the browser you took them in, and it keeps the last ten."
            to="/mock-interview"
            action="Choose a round"
          />
        </>
      )
    }
    return interview.now ? (
      <Interview key={interview.id} interview={interview} now={interview.now} round={round} />
    ) : (
      <Review key={interview.id} interview={interview} label={round.label} />
    )
  }

  const id = params.get('round')
  const isProjects = id === PROJECT_ROUND.id
  const fixed = fixedRounds.find((r) => r.id === id)
  if (fixed?.id === SUMS || params.has('fixed')) {
    if (isProjects) return <FixedProjectRound role={role.id} asked={asked} onAsk={onAsk} />
    if (fixed) return <FixedRound key={fixed.id} round={fixed} />
  }
  if (id && (isProjects || fixed)) {
    const open = interviews.find((one) => one.now && one.roundId === id && one.role === role.id)
    if (open) return <Navigate to={`?interview=${open.id}`} replace />
    return <Before key={id} round={fixed ? { ...fixed, count: fixed.script.length } : projects(role)} role={role.id} />
  }

  const showsQuestions = params.get('tab') === 'questions'
  return (
    <>
      <PageHeader title="Mock interviews" sub={`Take ${role.label} interviews against the clock, in writing.`} />
      <div className="mb-8">
        <Tabs
          label="What to look at"
          value={showsQuestions ? 'questions' : 'rounds'}
          onChange={(tab) => setParams(tab === 'questions' ? { tab } : {}, { replace: true })}
          items={[
            { value: 'rounds', label: 'Rounds' },
            { value: 'questions', label: 'Project questions' },
          ]}
        />
      </div>
      {showsQuestions ? (
        <ProjectQuestionList role={role} kind={params.get('kind')} />
      ) : (
        <Rounds role={role} interviews={interviews.filter((one) => one.role === role.id)} />
      )}
    </>
  )
}

/** What the rounds are like today. Says nothing until the server has answered. */
function Interviewer() {
  const { status } = useInterviewStatus()
  if (!status) return null
  const { on, interviewsLeftToday: left } = status
  return (
    <p className="text-xs text-muted">
      {!on
        ? 'The interviewer isn’t switched on, so nobody marks your answers'
        : left === 0
          ? 'You’ve used today’s interviews. More after midnight'
          : `${left === 1 ? '1 interview' : `${left} interviews`} with Claude left today`}
    </p>
  )
}

function Rounds({ role, interviews }: { role: Role; interviews: Saved[] }) {
  const rounds = [projects(role), ...ROUNDS[role.id].map((round) => ({ ...round, count: round.script.length }))]
  const over = interviews.filter((one) => !one.now)
  return (
    <div className="grid items-start gap-x-14 max-lg:grid-cols-1 max-lg:gap-y-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-10">
        <section>
          <SectionTitle right={<Interviewer />}>Rounds for {role.label}</SectionTitle>
          <ul className="divide-y divide-line-soft border-t border-line">
            {rounds.map(({ id, label, desc, count, minutes }) => {
              const open = interviews.find((one) => one.now && one.roundId === id)
              const word = open ? 'Continue' : id === SUMS ? 'Start' : 'Open'
              return (
                <li key={id} className="flex items-center gap-8 py-5 max-sm:gap-4">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold">{label}</h3>
                    <p className="mt-0.5 max-w-[65ch] text-pretty text-sm">{desc}</p>
                    <p className="mt-1 text-xs tabular-nums text-muted">
                      {open ? `Under way, at question ${open.now!.question} of ${open.questions}` : `${count} ${id === SUMS ? 'sums' : 'questions'} · ${minutes} min`}
                    </p>
                  </div>
                  <Link
                    to={open ? `?interview=${open.id}` : `?round=${id}`}
                    aria-label={`${word} ${label}`}
                    className={buttonClass('secondary', 'sm', 'w-20')}
                  >
                    {word}
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
        {over.length > 0 && <Reviews interviews={over} />}
      </div>
      <section>
        <SectionTitle>Before an interview</SectionTitle>
        <div className="border-t border-line pt-3.5">
          <AdviceList items={INTERVIEW_ADVICE.filter((a) => !a.roles || a.roles.includes(role.id))} />
        </div>
      </section>
    </div>
  )
}

function Reviews({ interviews }: { interviews: Saved[] }) {
  return (
    <section>
      <SectionTitle right={<p className="text-xs text-muted">Kept in this browser only</p>}>Your reviews</SectionTitle>
      <ul className="divide-y divide-line-soft border-t border-line">
        {interviews.map(({ id, roundId, startedAt, review }) => (
          <li key={id} className="flex items-baseline gap-6 py-3 text-sm max-sm:flex-wrap max-sm:gap-x-4 max-sm:gap-y-0">
            <Link to={`?interview=${id}`} className="w-52 shrink-0 font-medium hover:underline max-lg:min-h-11 max-lg:content-center max-sm:w-auto max-sm:flex-1">
              {roundOf(roundId)?.label}
            </Link>
            <span className="min-w-0 flex-1 truncate text-muted max-sm:order-last max-sm:line-clamp-2 max-sm:basis-full max-sm:whitespace-normal">{review ? review.next : 'Not written yet'}</span>
            <time dateTime={new Date(startedAt).toISOString()} className="shrink-0 text-xs tabular-nums text-muted">
              {new Date(startedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
            </time>
          </li>
        ))}
      </ul>
    </section>
  )
}
