import { useState, type ReactNode } from 'react'
import { Check, X } from 'lucide-react'
import type { ReviewedQuestion } from '@shared/contracts/attempts'
import { Tick } from '@/components/ui/Field'
import { SectionTitle } from '@/components/ui/Page'
import { useWide } from '@/hooks/useWide'
import { cn } from '@/lib/cn'
import { QuestionText } from './QuestionText'
import { ReviewFrame } from './ReviewFrame'

/** Undefined when we have the questions but not what was picked. */
const resultOf = ({ picked, answer }: ReviewedQuestion) =>
  picked === undefined ? undefined : picked === null ? 'Not attempted' : picked === answer ? 'Correct' : 'Wrong'

const TEXT = { Correct: 'text-correct', Wrong: 'text-danger', 'Not attempted': 'text-muted' }
const BOX = {
  Correct: 'border-transparent bg-correct-soft text-correct',
  Wrong: 'border-danger font-semibold text-danger',
  'Not attempted': 'border-dashed border-control text-muted',
}

function Option({ question: { options, picked, answer }, at }: { question: ReviewedQuestion; at: number }) {
  const right = at === answer
  const mine = at === picked
  const Icon = right ? Check : X
  return (
    <p
      className={cn(
        'flex items-start gap-x-2.5 rounded-lg px-3 py-1.5 text-sm max-sm:flex-wrap',
        right ? 'bg-correct-soft font-medium text-correct' : mine ? 'bg-danger/8 text-danger' : 'text-muted',
      )}
    >
      <span className="w-3.5 shrink-0">{String.fromCharCode(65 + at)}</span>
      <span className="min-w-0 flex-1 wrap-anywhere">{options[at]}</span>
      {(right || mine) && (
        <span className="flex shrink-0 items-center gap-1 pt-px text-xs font-medium max-sm:basis-full max-sm:pl-6">
          <Icon className="size-3.5" />
          {mine ? 'You picked this' : 'Right answer'}
        </span>
      )}
    </p>
  )
}

/** Every question of a marked paper, with the right answer, what was picked if we have it, and why. */
export function QuestionReview({ questions, score }: { questions: ReviewedQuestion[]; score: ReactNode }) {
  const wide = useWide()
  const [onlyMissed, setOnlyMissed] = useState(false)
  const results = questions.map(resultOf)
  const missed = results.filter((r) => r && r !== 'Correct').length
  const isShown = (i: number) => !onlyMissed || results[i] !== 'Correct'

  const links = (
    <nav aria-label="Questions" className="grid grid-cols-8 gap-1 max-lg:grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))]">
      {results.map((result, i) => (
        <a
          key={i}
          href={isShown(i) ? `#q${i + 1}` : undefined}
          aria-label={`Question ${i + 1}${result ? `, ${result.toLowerCase()}` : ''}`}
          className={cn(
            'grid aspect-square place-items-center rounded-md border text-2xs tabular-nums',
            result ? BOX[result] : 'border-line text-muted',
            isShown(i) ? 'hover:border-ink' : 'opacity-40',
          )}
        >
          {i + 1}
        </a>
      ))}
    </nav>
  )

  return (
    <ReviewFrame
      aside={
        <>
          {score}
          {wide ? (
            links
          ) : (
            // Above the first question on a phone, where 80 of them would be a screen of numbers.
            <details open={questions.length <= 30}>
              <summary className="w-fit text-sm text-muted">Go to a question</summary>
              <div className="mt-1">{links}</div>
            </details>
          )}
        </>
      }
    >
      <SectionTitle
        right={
          missed > 0 && (
            <label className="flex cursor-pointer items-center gap-2.5 text-sm">
              <Tick checked={onlyMissed} onChange={(e) => setOnlyMissed(e.target.checked)} />
              Only the {missed} I missed
            </label>
          )
        }
      >
        Question review
      </SectionTitle>
      <ol className="divide-y divide-line-soft border-t border-line">
        {questions.map((q, i) => {
          const result = results[i]
          return (
            isShown(i) && (
              <li key={i} id={`q${i + 1}`} className="flex scroll-mt-4 gap-4 py-6 max-sm:gap-1.5">
                <span className="w-6 shrink-0 text-sm tabular-nums leading-relaxed text-muted">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start gap-6 max-sm:flex-col-reverse max-sm:gap-1">
                    <div className="min-w-0 flex-1 text-sm font-medium max-sm:w-full max-sm:flex-none">
                      <QuestionText question={q} />
                    </div>
                    {result && <span className={cn('shrink-0 text-xs font-medium leading-relaxed', TEXT[result])}>{result}</span>}
                  </div>
                  <div className={cn('-ml-3 mt-3 grid gap-0.5', q.options.every((o) => o.length < 20) && 'sm:grid-cols-2')}>
                    {q.options.map((_, at) => (
                      <Option key={at} question={q} at={at} />
                    ))}
                  </div>
                  <p className="mt-3 max-w-[70ch] whitespace-pre-line text-sm">{q.explain}</p>
                </div>
              </li>
            )
          )
        })}
      </ol>
    </ReviewFrame>
  )
}
