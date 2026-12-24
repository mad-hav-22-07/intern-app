import { CheckCircle2, Circle, XCircle } from 'lucide-react'
import type { ReviewedQuestion } from '@shared/contracts/attempts'
import { Card, CardHead } from '@/components/ui/Card'
import { cn } from '@/lib/cn'
import { QuestionText } from './QuestionText'

/** Every question of a marked paper, with the right answer, what was picked if we have it, and why. */
export function QuestionReview({ questions }: { questions: ReviewedQuestion[] }) {
  return (
    <Card>
      <CardHead title="Question review" />
      <ol className="space-y-3 p-5 pt-3.5">
        {questions.map((q, i) => {
          const ok = q.picked === q.answer
          const Icon = q.picked === undefined ? Circle : ok ? CheckCircle2 : XCircle
          return (
            <li key={i} className={cn('rounded-xl border p-4', ok ? 'border-correct/30 bg-correct-soft' : 'border-line bg-surface-2')}>
              <div className="flex items-start gap-3">
                <Icon
                  aria-hidden
                  className={cn('mt-0.5 size-4.5 shrink-0', q.picked === undefined ? 'text-muted' : ok ? 'text-correct' : 'text-danger')}
                />
                <span className="shrink-0 text-sm font-medium leading-relaxed tabular-nums text-muted">Q{i + 1}.</span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium"><QuestionText question={q} /></div>
                  <p className="mt-2 text-xs text-muted">
                    Correct: <b className="text-correct">{q.options[q.answer]}</b>
                    {q.picked === null && <> · <b className="text-warn">not attempted</b></>}
                    {typeof q.picked === 'number' && !ok && (
                      <> · you chose <b className="text-danger">{q.options[q.picked]}</b></>
                    )}
                  </p>
                  <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-muted">{q.explain}</p>
                </div>
              </div>
            </li>
          )
        })}
      </ol>
    </Card>
  )
}
