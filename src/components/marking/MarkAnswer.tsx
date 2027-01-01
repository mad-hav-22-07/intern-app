import { useEffect, useState } from 'react'
import { markingStatus, type CaseMark, type MarkingReply, type MarkingStatus } from '@shared/contracts/marking'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { api } from '@/lib/api'
import { cn } from '@/lib/cn'

/* Marking a written guesstimate the way an interviewer would: points out of 100, a label, each step and
   each check, and what to do next. Shown only on cases that have the details the marking needs. */

const LABEL_TONE: Record<CaseMark['label'], 'correct' | 'accent' | 'neutral' | 'warn' | 'danger'> = {
  Distinctive: 'correct',
  'Very good': 'correct',
  Good: 'accent',
  Adequate: 'warn',
  Insufficient: 'danger',
}
const LEVEL_CLASS = { Yes: 'text-correct', Partly: 'text-warn', No: 'text-danger' } as const

export function MarkAnswer({ caseId, answer }: { caseId: string; answer: string }) {
  const [status, setStatus] = useState<MarkingStatus | null>(null)
  const [marked, setMarked] = useState<{ answer: string; mark: CaseMark } | null>(null)
  const [marking, setMarking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const leaving = new AbortController()
    api
      .get<unknown>('/marking', leaving.signal, true)
      // Anything that isn't the shape we expect leaves the panel hidden.
      .then((reply) => setStatus(markingStatus.safeParse(reply).data ?? null))
      .catch(() => undefined)
    return () => leaving.abort()
  }, [])

  // Only cases with marking details get the panel.
  if (!status?.caseIds.includes(caseId)) return null

  const upToDate = marked?.answer.trim() === answer.trim()
  const canMark = status.on && status.marksLeftToday > 0 && answer.trim().length > 0 && !marking && !upToDate

  async function mark() {
    setMarking(true)
    setError(null)
    try {
      const reply = await api.post<MarkingReply>('/marking', { caseId, answer })
      setMarked({ answer, mark: reply.mark })
      setStatus((s) => s && { ...s, marksLeftToday: reply.marksLeftToday })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setMarking(false)
    }
  }

  return (
    <section aria-labelledby="marking" className="space-y-4">
      <div>
        <h2 id="marking" className="text-base font-semibold">Mark my answer like an interviewer</h2>
        <p className="mt-1 text-xs text-muted">
          {status.on
            ? `Marks your thinking, not how close your number is. ${status.marksLeftToday} left today. Gemini can misread an answer, so treat it as a second opinion.`
            : 'Marking isn’t switched on yet.'}
        </p>
      </div>
      <Button variant="secondary" disabled={!canMark} onClick={mark} aria-describedby="marking">
        {marking ? 'Marking… (about 10 seconds)' : upToDate ? 'Marked' : 'Mark my answer'}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {marked && <Mark mark={marked.mark} isOld={!upToDate} />}
    </section>
  )
}

function Mark({ mark, isOld }: { mark: CaseMark; isOld: boolean }) {
  const { total, label, steps, checks, deduction, cap, feedback } = mark
  return (
    <div className={cn('anim-in space-y-5', isOld && 'opacity-60')}>
      {isOld && <p className="text-xs text-muted">This is about an earlier version of your answer.</p>}
      <div className="flex items-baseline gap-3">
        <span className="text-2xl font-semibold tabular-nums">{total}</span>
        <span className="text-sm text-muted">/ 100</span>
        <Badge tone={LABEL_TONE[label]}>{label}</Badge>
      </div>
      {deduction && (
        <p className="text-sm">
          −{deduction.points} points: {deduction.reason}
        </p>
      )}
      {cap && <p className="text-sm">{cap}</p>}

      {(feedback.bestPart || feedback.fixFirst) && (
        <dl className="max-w-prose space-y-3 text-sm leading-relaxed">
          {feedback.bestPart && (
            <div>
              <dt className="font-medium">Best part</dt>
              <dd>{feedback.bestPart}</dd>
            </div>
          )}
          {feedback.fixFirst && (
            <div>
              <dt className="font-medium">Fix this first</dt>
              <dd>{feedback.fixFirst}</dd>
            </div>
          )}
          {feedback.tryThis && (
            <div>
              <dt className="font-medium">Try this</dt>
              <dd>{feedback.tryThis}</dd>
            </div>
          )}
        </dl>
      )}

      <ul className="divide-y divide-line border-y border-line text-sm">
        {steps.map(({ step, points, outOf }) => (
          <li key={step} className="py-3">
            <details>
              <summary className="flex cursor-pointer justify-between gap-3 font-medium">
                <span>{step}</span>
                <span className="tabular-nums text-muted">
                  {points} / {outOf}
                </span>
              </summary>
              <ul className="mt-2 space-y-2">
                {checks
                  .filter((c) => c.step === step)
                  .map((c) => (
                    <li key={c.id}>
                      <span className={cn('font-medium', LEVEL_CLASS[c.level])}>{c.level}</span> · {c.label}
                      {c.why && <span className="block text-xs text-muted">{c.why}</span>}
                      {c.quote && <q className="block text-xs italic text-muted">{c.quote}</q>}
                    </li>
                  ))}
              </ul>
            </details>
          </li>
        ))}
      </ul>
    </div>
  )
}
