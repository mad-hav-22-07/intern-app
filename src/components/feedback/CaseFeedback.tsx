import type { Ref } from 'react'
import { Check } from 'lucide-react'
import type { CaseFeedback as Feedback, FeedbackPart, FeedbackProblem } from '@shared/contracts/feedback'

/** The student's words, looking as they do in the answer box. */
const QUOTE = '-mx-0.5 box-decoration-clone rounded-xs bg-accent-soft px-0.5 font-medium wrap-anywhere'

function Problem({
  problem: { quote, wrong, why, fix, sum },
  part,
  n,
  onFind,
}: {
  problem: FeedbackProblem
  part: string
  n: number
  /** Left out when those words are no longer in the answer. */
  onFind?: () => void
}) {
  return (
    <li className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-y-4 py-6">
      <span aria-hidden className="text-base font-semibold tabular-nums">{n}</span>
      <div className="max-w-prose">
        <h3 className="text-base font-semibold">
          <span className="sr-only">Problem {n}: </span>
          {part}
        </h3>
        <p className="mt-1 text-sm leading-relaxed">
          {quote === null ? (
            <span className="text-muted">Missing from your answer</span>
          ) : onFind ? (
            <button type="button" onClick={onFind} aria-label={`“${quote}”, find it in your answer`} className="text-left hover:underline">
              <span className={QUOTE}>{quote}</span>
            </button>
          ) : (
            <q className={QUOTE}>{quote}</q>
          )}
        </p>
        <p className="mt-2.5 text-sm leading-relaxed wrap-anywhere">
          {wrong} <span className="text-muted">{why}</span>
        </p>
      </div>
      <h4 className="text-base font-semibold">Fix</h4>
      <div className="max-w-prose text-base font-medium wrap-anywhere">
        <p>{fix}</p>
        {sum && <p className="mt-1">{sum}</p>}
      </div>
    </li>
  )
}

const STATES: { state: FeedbackPart['state']; label: string }[] = [
  { state: 'needs work', label: 'Needs work' },
  { state: 'missing', label: 'Missing' },
  { state: 'good', label: 'Good' },
]

function Parts({ parts }: { parts: FeedbackPart[] }) {
  const groups = STATES.map((group) => ({ ...group, names: parts.filter(({ state }) => state === group.state).map((p) => p.label) }))
  return (
    <dl className="mt-4 grid grid-cols-[6.5rem_minmax(0,1fr)] gap-y-1 text-sm">
      {groups
        .filter(({ names }) => names.length)
        .map(({ state, label, names }) => (
          <div key={state} className="contents">
            <dt className={state === 'good' ? 'flex items-center gap-1 text-correct' : 'text-muted'}>
              {label} {state === 'good' && <Check className="size-3.5" />}
            </dt>
            <dd>{names.join(', ')}</dd>
          </div>
        ))}
    </dl>
  )
}

/** The feedback on one answer, like an editor's notes: what is wrong first, worst at the top. */
export function CaseFeedback({
  feedback: { standing, parts, problems, works, next },
  isOld,
  canFind,
  onFind,
  heading,
}: {
  feedback: Feedback
  /** The student has changed the answer since. */
  isOld: boolean
  /** Whether the words of problem `n` are still in the answer. */
  canFind: (n: number) => boolean
  onFind: (n: number) => void
  heading: Ref<HTMLHeadingElement>
}) {
  const nothingToJudge = parts.every(({ state }) => state === 'missing')
  return (
    <section aria-labelledby="feedback">
      <h2 id="feedback" ref={heading} tabIndex={-1} className="scroll-mt-8 text-xl font-semibold">
        Feedback on your answer
      </h2>
      {isOld && (
        <p className="mt-2 rounded-lg bg-surface-2 px-3 py-2 text-sm">
          You’ve changed your answer since. This is about how it was before.
        </p>
      )}
      <p className="mt-2 max-w-prose text-base wrap-anywhere">{standing}</p>
      {!nothingToJudge && <Parts parts={parts} />}

      {problems.length > 0 ? (
        <ol aria-label="Problems, worst first" className="mt-5 divide-y divide-line-soft border-y border-line">
          {problems.map((problem, i) => (
            <Problem
              key={i}
              n={i + 1}
              problem={problem}
              part={parts.find(({ id }) => id === problem.part)?.label ?? ''}
              onFind={canFind(i + 1) ? () => onFind(i + 1) : undefined}
            />
          ))}
        </ol>
      ) : (
        !nothingToJudge && <p className="mt-5 border-t border-line pt-5 text-sm">Claude found no problem to point out.</p>
      )}

      {works.length > 0 && (
        <div className="mt-6">
          <h3 className="text-base font-semibold">Keep doing this</h3>
          <ul className="mt-2 max-w-prose space-y-3 text-sm leading-relaxed wrap-anywhere">
            {works.map(({ quote, why }, i) => (
              <li key={i}>
                <q className="font-medium">{quote}</q>
                <span className="block text-muted">{why}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-6 max-w-prose">
        <h3 className="text-base font-semibold">First thing next time</h3>
        <p className="mt-1 text-sm leading-relaxed wrap-anywhere">{next}</p>
      </div>
      <p className="mt-5 max-w-prose text-xs text-muted">
        Claude, an AI model, wrote this and can be wrong. Whether a sum is right was worked out by our own code.
      </p>
    </section>
  )
}
