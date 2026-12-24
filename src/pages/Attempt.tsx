import { ArrowLeft } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { MAX_CODE, type Attempt, type RoundProblem } from '@shared/contracts/attempts'
import { uuid } from '@shared/contracts/common'
import { QuestionReview } from '@/components/exam/QuestionReview'
import { ResultFacts } from '@/components/exam/ResultFacts'
import { dayAndTime } from '@/components/friends/challengeState'
import { duration, findPaper, titleOf } from '@/components/friends/papers'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { useApi } from '@/components/friends/useApi'
import { buttonClass } from '@/components/ui/Button'
import { Card, CardHead } from '@/components/ui/Card'
import { EmptyState, PageHeader } from '@/components/ui/Page'
import { Ring } from '@/components/ui/Progress'
import { LANGS, PROBLEM_MAP } from '@/data/coding'

export default function AttemptPage() {
  const { id = '' } = useParams()
  const isId = uuid.safeParse(id).success
  const { data, stale, error, missing, reload } = useApi<Attempt>(isId ? `/attempts/${id}` : null)

  return (
    <div className="space-y-5">
      <Link to="/attempts" className="flex w-fit items-center gap-1.5 text-xs text-muted hover:text-ink">
        <ArrowLeft className="size-3.5" /> My attempts
      </Link>
      {!isId || missing ? (
        <EmptyState
          title="No attempt of yours is here"
          sub="You can open a paper once you have finished it, and only your own."
          action={<Link to="/attempts" className={buttonClass()}>Go to My attempts</Link>}
        />
      ) : (
        <>
          {error && <LoadError message={error} onRetry={reload} />}
          {data && !stale ? <Review attempt={data} /> : !error && <RowSkeletons />}
        </>
      )}
    </div>
  )
}

function Review({ attempt }: { attempt: Attempt }) {
  const { kind, score, total, minutes, durationSecs, saved, opponent, questions, problems } = attempt
  const pct = Math.round((score / total) * 100)
  const time = `${duration(durationSecs)}${minutes ? ` of ${minutes}m` : ''}`
  const blank = questions.filter((q) => q.picked === null).length
  const facts: [string, string][] =
    kind === 'coding'
      ? [['Test cases passed', `${score} of ${total}`]]
      : saved
        ? [['Correct', `${score}`], ['Wrong', `${total - blank - score}`], ['Not attempted', `${blank}`]]
        : [['Correct', `${score} of ${total}`]]

  return (
    <>
      <PageHeader
        title={attempt.title ?? titleOf(findPaper([], attempt.paperId))}
        sub={[`Finished ${dayAndTime(attempt.finishedAt, Date.now())}`, opponent && `Challenge with ${opponent}`]
          .filter(Boolean)
          .join(' · ')}
      />
      <Card className="grid gap-6 p-5 lg:grid-cols-[auto_1fr]">
        <Ring value={pct} label={`${score}/${total}`} sub={`${pct}%`} />
        <div className="space-y-3.5">
          <ResultFacts facts={[...facts, ['Time taken', time]]} />
          {!saved && <p className="max-w-prose text-sm text-muted">{whatIsMissing(attempt)}</p>}
        </div>
      </Card>
      {questions.length > 0 && <QuestionReview questions={questions} />}
      {problems.map((p) => <ProblemReview key={p.problemId} problem={p} />)}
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
    <Card>
      <CardHead
        title={title}
        sub={submitted ? `${passed} of ${total} test cases passed · ${language}` : 'You never submitted this one'}
        action={
          PROBLEM_MAP[problemId] && (
            <Link to={`/practice/${problemId}`} aria-label={`Practise ${title}`} className={buttonClass('secondary', 'sm')}>
              Practise it
            </Link>
          )
        }
      />
      <div className="p-5 pt-3.5">
        {submitted ? (
          <pre tabIndex={0} aria-label={`Your code for ${title}`} className="scroll-thin max-h-[32rem] overflow-auto rounded-lg border border-line bg-surface-2 px-3 py-2 font-mono text-2xs leading-5">
            {submitted.code}
          </pre>
        ) : (
          <p className="text-sm text-muted">Only submitted code is kept.</p>
        )}
        {submitted?.code.length === MAX_CODE && (
          <p className="mt-2 text-xs text-muted">Only the first {MAX_CODE.toLocaleString('en-IN')} characters were kept.</p>
        )}
      </div>
    </Card>
  )
}
