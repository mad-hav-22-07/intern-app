import { useEffect, useRef } from 'react'
import { Check, LoaderCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { InterviewProblem, InterviewReview, ReviewedQuestion } from '@shared/contracts/interviews'
import { Button, buttonClass } from '@/components/ui/Button'
import { BackLink, PageHeader, SectionTitle } from '@/components/ui/Page'
import { useInterview, type Interview, type Said } from '@/hooks/useInterviews'
import { isWide, phoneToTop } from '@/hooks/useWide'
import { useNoInterruptions } from '@/lib/onClock'

/** The student's side on the left, what the interviewer makes of it on the right. */
const SIDES = 'grid gap-x-12 max-lg:grid-cols-1 max-lg:gap-y-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]'
/** The student's words, marked as with a pen. The feedback on written cases marks them the same way. */
const QUOTE = '-mx-0.5 box-decoration-clone rounded-xs bg-accent-soft px-0.5 font-medium wrap-anywhere'

function Problem({ problem: { quote, wrong, why, fix }, isSmall, said }: { problem: InterviewProblem; isSmall: boolean; said: Said[] }) {
  const wentOn = quote !== null && said.findIndex(({ answer }) => answer.includes(quote)) < said.length - 1
  return (
    <li className={`${SIDES} border-t border-line-soft py-5 text-sm leading-relaxed`}>
      <div>
        <p>{quote === null ? <span className="text-muted">Missing from your answer</span> : <q className={QUOTE}>{quote}</q>}</p>
        {wentOn && <p className="mt-1 text-xs text-muted">You said more after this.</p>}
      </div>
      <div className="max-w-[62ch] wrap-anywhere">
        <p>
          {wrong} {!isSmall && <span className="text-muted">{why}</span>}
        </p>
        <div className="mt-3 grid grid-cols-[2.5rem_minmax(0,1fr)] text-base">
          <h3 className="font-semibold">Fix</h3>
          <p className="font-medium">{fix}</p>
        </div>
      </div>
    </li>
  )
}

const STATE = { good: 'Good', 'needs work': 'Needs work', missing: 'Missing' }

function Question({ reviewed: { text, state, problems, goodAnswer, question }, said }: { reviewed: ReviewedQuestion; said: Said[] }) {
  return (
    <li className="border-t border-control pb-10 pt-4">
      <div className="flex items-start justify-between gap-8 max-sm:flex-col max-sm:gap-1">
        <h2 className="max-w-[70ch] text-base font-semibold text-pretty wrap-anywhere">
          {question}. {text}
        </h2>
        <p className={`flex shrink-0 items-center gap-1 pt-0.5 text-sm font-medium ${state === 'good' ? 'text-correct' : state === 'missing' ? 'text-danger' : 'text-warn'}`}>
          {state === 'good' && <Check className="size-4" />}
          {state === 'good' && problems.length > 0 ? 'Good, with one small point' : STATE[state]}
        </p>
      </div>
      {problems.length > 0 && (
        <ol aria-label="Problems, worst first" className="mt-4">
          {problems.map((problem, i) => <Problem key={i} problem={problem} isSmall={state === 'good'} said={said} />)}
        </ol>
      )}
      <div className={`${SIDES} border-t border-line-soft py-5 text-sm leading-relaxed ${problems.length ? '' : 'mt-4'}`}>
        <h3 className="font-semibold">What a good answer has</h3>
        <p className="max-w-[62ch] whitespace-pre-line wrap-anywhere">{goodAnswer}</p>
      </div>
      <details className="border-t border-line-soft pt-3">
        <summary className="w-fit text-sm text-muted hover:text-ink">What was said</summary>
        <div className="mt-3"><Conversation said={said} /></div>
      </details>
    </li>
  )
}

function Conversation({ said }: { said: Said[] }) {
  return (
    <ol className="max-w-[70ch] space-y-5 text-sm">
      {said.map(({ asked, hint, answer }, i) => (
        <li key={i} className="wrap-anywhere">
          <p className="text-muted"><span className="sr-only">The interviewer: </span>{asked}</p>
          {hint && <p className="mt-1 text-muted">Hint you asked for: {hint}</p>}
          <p className="mt-1.5 whitespace-pre-wrap"><span className="sr-only">You: </span>{answer}</p>
        </li>
      ))}
    </ol>
  )
}

function Written({ review: { questions, works }, interview: { said, questions: total } }: { review: InterviewReview; interview: Interview }) {
  const notReached = total - questions.length
  return (
    <>
      <ol>
        {questions.map((reviewed) => (
          <Question key={reviewed.question} reviewed={reviewed} said={said.filter((s) => s.question === reviewed.question)} />
        ))}
      </ol>
      {notReached > 0 && (
        <p className="border-t border-control pb-10 pt-4 text-sm text-muted">
          You ended before the last {notReached === 1 ? 'question' : `${notReached} questions`}, so {notReached === 1 ? 'it isn’t' : 'they aren’t'} reviewed.
        </p>
      )}
      {works.length > 0 && (
        <section className="border-t border-control pt-4">
          <SectionTitle>What worked</SectionTitle>
          <ul className="text-sm leading-relaxed">
            {works.map(({ question, quote, why }, i) => (
              <li key={i} className={`${SIDES} border-t border-line-soft py-4`}>
                <p><q className={QUOTE}>{quote}</q></p>
                <p className="max-w-[62ch] wrap-anywhere">
                  {why} <span className="text-muted">In question&nbsp;{question}.</span>
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

/** An interview that is over: its review, or what became of it. */
export function Review({ interview, label }: { interview: Interview; label: string }) {
  const { review, said, id, startedAt, roundId } = interview
  const { waiting, failure, review: ask } = useInterview(id)
  useNoInterruptions(waiting === 'review')
  const verdict = useRef<HTMLHeadingElement>(null)
  const wasMissing = useRef(!review)
  // Someone who waited for it is taken to its first line. On a phone that would push the title off the screen.
  useEffect(() => {
    if (review && wasMissing.current) verdict.current?.focus({ preventScroll: !isWide() })
    phoneToTop()
  }, [review])

  const day = new Date(startedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })
  return (
    <>
      <BackLink to="/mock-interview">Mock interviews</BackLink>
      <PageHeader
        title={label}
        sub={
          review
            ? `Review of your interview on ${day}. It stays in this browser, under Mock interviews.`
            : `Your interview on ${day}`
        }
      />
      {review ? (
        <>
          <div className="mb-10 grid items-start gap-x-14 max-lg:grid-cols-1 max-lg:gap-y-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <h2 ref={verdict} tabIndex={-1} className="max-w-[50ch] text-xl font-medium text-pretty outline-none wrap-anywhere">
              {review.standing}
            </h2>
            <section>
              <h2 className="text-base font-semibold">Practise next</h2>
              <p className="mt-1 text-sm leading-relaxed wrap-anywhere">{review.next}</p>
            </section>
          </div>
          <p className="mb-6 text-xs text-muted">
            Claude, an AI model, wrote this review and can be wrong. The good answers are ours. Where a fix is about your own story, say only what really happened.
          </p>
          <Written review={review} interview={interview} />
          <Link to={`?round=${roundId}`} className={buttonClass('secondary', 'md', 'mt-6')}>Take this round again</Link>
        </>
      ) : (
        <>
          <div className="mb-10 max-w-3xl" role={failure ? 'alert' : 'status'}>
            {waiting ? (
              <>
                <h2 className="flex items-center gap-3 text-xl font-semibold">
                  <LoaderCircle className="size-5 animate-spin text-muted" /> The interviewer is writing your review
                </h2>
                <p className="mt-2 text-sm text-muted">This can take half a minute. You can look at another page meanwhile.</p>
              </>
            ) : (
              <>
                <h2 className="text-xl font-semibold">Your review isn’t written yet</h2>
                <p className="mt-2 text-sm">
                  {failure ? failure.message : 'The page was closed before it arrived. Ask for it again.'} Your answers are below.
                </p>
                {failure?.offer !== 'nothing' && (
                  <div className="mt-5 flex flex-wrap gap-3">
                    {failure?.offer !== 'new interview' && <Button variant="primary" onClick={ask}>Get my review</Button>}
                    <Link to="/mock-interview" className={buttonClass()}>Choose another round</Link>
                  </div>
                )}
              </>
            )}
          </div>
          <SectionTitle>What was said</SectionTitle>
          <div className="border-t border-line pt-4"><Conversation said={said} /></div>
        </>
      )}
    </>
  )
}
