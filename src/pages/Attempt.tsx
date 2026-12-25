import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { MAX_CODE, type Attempt, type RoundProblem } from '@shared/contracts/attempts'
import { uuid } from '@shared/contracts/common'
import { keptRound } from '@/components/exam/endedRounds'
import { QuestionReview } from '@/components/exam/QuestionReview'
import { ReviewFrame, Score } from '@/components/exam/ReviewFrame'
import { RoundReport } from '@/components/exam/RoundReport'
import { dayAndTime } from '@/components/friends/challengeState'
import { duration, findPaper, titleOf } from '@/components/friends/papers'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { useApi } from '@/components/friends/useApi'
import { buttonClass } from '@/components/ui/Button'
import { BackLink, Missing, PageHeader, SectionTitle } from '@/components/ui/Page'
import { Sideways } from '@/components/ui/Sideways'
import { useApp } from '@/context/AppContext'
import { LANGS, PROBLEM_MAP } from '@/data/coding'

export default function AttemptPage() {
  const { id = '' } = useParams()
  return (
    <>
      <BackLink to="/attempts">My attempts</BackLink>
      <Opened key={id} id={id} />
    </>
  )
}

/** From this browser if the server hasn't got it yet. */
function Opened({ id }: { id: string }) {
  const { rollNo } = useApp().profile
  const [kept] = useState(() => keptRound(rollNo, id))
  return kept ? <RoundReport ended={kept} /> : <Saved id={id} />
}

function Saved({ id }: { id: string }) {
  const isId = uuid.safeParse(id).success
  const { data, stale, error, missing, reload } = useApi<Attempt>(isId ? `/attempts/${id}` : null)

  if (!isId || missing) {
    return (
      <Missing
        title="No attempt of yours is here"
        sub="You can open a paper once you have finished it, and only your own."
        to="/attempts"
        action="Go to My attempts"
      />
    )
  }
  if (data && !stale) return <Review attempt={data} />
  return error ? <LoadError message={error} onRetry={reload} /> : <RowSkeletons />
}

function Review({ attempt }: { attempt: Attempt }) {
  const { kind, score, total, minutes, durationSecs, saved, opponent, questions, problems } = attempt
  const blank = questions.filter((q) => q.picked === null).length
  const facts: [string, string][] =
    kind === 'mcq' && saved
      ? [['Correct', `${score}`], ['Wrong', `${total - blank - score}`], ['Not attempted', `${blank}`]]
      : []
  const panel = (
    <Score
      score={score}
      total={total}
      unit={kind === 'coding' ? 'test cases passed' : 'questions right'}
      facts={[...facts, ['Time taken', `${duration(durationSecs)}${minutes ? ` of ${minutes}m` : ''}`]]}
    />
  )

  return (
    <>
      <PageHeader
        title={attempt.title ?? titleOf(findPaper([], attempt.paperId))}
        sub={`Finished ${dayAndTime(attempt.finishedAt, Date.now())}${opponent ? `, in a challenge with ${opponent}` : ''}.`}
      />
      {!saved && <p className="mb-8 max-w-prose text-sm">{whatIsMissing(attempt)}</p>}
      {questions.length ? (
        <QuestionReview questions={questions} score={panel} />
      ) : problems.length ? (
        <ReviewFrame aside={panel}>
          <SectionTitle>Problems</SectionTitle>
          <ol className="divide-y divide-line-soft border-t border-line">
            {problems.map((p) => <ProblemReview key={p.problemId} problem={p} />)}
          </ol>
        </ReviewFrame>
      ) : (
        <div className="w-60">{panel}</div>
      )}
    </>
  )
}

function whatIsMissing({ kind, questions }: Attempt) {
  if (kind === 'coding') return 'We have only the score of this round. The code you submitted was not kept.'
  return questions.length
    ? 'We have your score, but not what you picked. These are the questions of this challenge, drawn again, with the right answers.'
    : 'We have only the score of this paper. Its questions have changed since, or may have, so we can’t show the ones you got.'
}

function ProblemReview({ problem: { problemId, title, submitted, passed, total } }: { problem: RoundProblem }) {
  const language = LANGS.find((l) => l.id === submitted?.lang)?.label ?? submitted?.lang
  return (
    <li className="py-6">
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          <h3 className="wrap-anywhere text-sm font-semibold">{title}</h3>
          <p className="mt-0.5 text-xs tabular-nums text-muted">
            {submitted ? `${passed} of ${total} test cases passed · ${language}` : 'You never submitted this one, so there is no code.'}
          </p>
        </div>
        {PROBLEM_MAP[problemId] && (
          <Link to={`/practice/${problemId}`} aria-label={`Practise ${title}`} className={buttonClass('secondary', 'sm')}>
            Practise it
          </Link>
        )}
      </div>
      {submitted && (
        <Sideways
          label={`Your code for ${title}`}
          className="mt-3 max-h-[32rem] overflow-auto rounded-xl border border-line bg-surface-2 px-4 py-3 max-lg:max-h-96"
        >
          <pre className="w-max font-mono text-2xs leading-5">{submitted.code}</pre>
        </Sideways>
      )}
      {submitted?.code.length === MAX_CODE && (
        <p className="mt-2 text-xs text-muted">Only the first {MAX_CODE.toLocaleString('en-IN')} characters were kept.</p>
      )}
    </li>
  )
}
