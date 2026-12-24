import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, XCircle } from 'lucide-react'
import type { ExamPaper, ExamResult, ExamSubmission } from '@shared/contracts/exams'
import { ChallengeStanding } from '@/components/friends/ChallengeOutcome'
import { duration } from '@/components/friends/papers'
import { Button } from '@/components/ui/Button'
import { Card, CardHead } from '@/components/ui/Card'
import { Ring } from '@/components/ui/Progress'
import { useApp } from '@/context/AppContext'
import { cn } from '@/lib/cn'
import { QuestionText } from './QuestionText'
import { ResultFacts } from './ResultFacts'
import { useSend } from './unsent'

/** Sends the answers to be marked, then shows the score and every question's explanation. */
export function McqResult({
  paper,
  submission,
  onExit,
}: {
  paper: ExamPaper
  submission: ExamSubmission
  onExit: () => void
}) {
  const { logActivity } = useApp()
  const { reply, error, canRetry, send } = useSend<ExamResult>(
    `/exams/${paper.id}/submit`,
    submission,
    submission.challengeId ?? paper.id,
  )
  // Not at the end of the paper, when the connection may be down. A paper refused for good still counts.
  const settled = reply !== null || (error !== undefined && !canRetry)
  useEffect(() => {
    if (settled) logActivity('mock-exam')
  }, [settled, logActivity])

  const back = (
    <Button variant="ghost" size="sm" onClick={onExit}>
      <ArrowLeft className="size-4" /> {submission.challengeId ? 'Back to challenges' : 'Back to all papers'}
    </Button>
  )

  if (!reply) {
    return (
      <div className="space-y-5">
        {back}
        <Card className="mx-auto max-w-xl p-6">
          <h1 className="text-lg font-semibold tracking-tight">{paper.title}</h1>
          <p role="status" className="mt-2 text-sm text-muted">{error ?? 'Marking your answers'}</p>
          {canRetry && (
            <>
              <p className="mt-2 text-sm text-muted">Your answers are saved in this browser until they go through.</p>
              <Button variant="primary" className="mt-4" onClick={send}>Send again</Button>
            </>
          )}
        </Card>
      </div>
    )
  }

  const { score, total, durationSecs, review, challenge } = reply
  const blank = review.filter((q) => q.picked === null).length
  const pct = Math.round((score / total) * 100)
  return (
    <div className="space-y-5">
      {back}

      <Card>
        <CardHead title="Results" sub={paper.title} />
        <div className="grid gap-6 p-5 pt-4 lg:grid-cols-[auto_1fr]">
          <Ring value={pct} label={`${score}/${total}`} sub={`${pct}%`} />
          <div className="space-y-3.5">
            <ResultFacts
              facts={[
                ['Correct', `${score}`],
                ['Wrong', `${total - blank - score}`],
                ['Not attempted', `${blank}`],
                ['Time taken', `${duration(durationSecs)} of ${paper.minutes}m`],
              ]}
            />
            {challenge && <ChallengeStanding challenge={challenge} />}
            {paper.role === 'consult' && (
              <p className="text-sm">
                <Link to="/practice?type=cases&topic=Guesstimate" className="font-medium text-accent hover:underline">
                  Work through a full guesstimate
                </Link>
                , with follow-up questions and no clock.
              </p>
            )}
          </div>
        </div>
      </Card>

      <Card>
        <CardHead title="Question review" />
        <ol className="space-y-3 p-5 pt-3.5">
          {review.map((q, i) => {
            const ok = q.picked === q.answer
            return (
              <li key={i} className={cn('rounded-xl border p-4', ok ? 'border-accent/30 bg-accent-soft/30' : 'border-line bg-surface-2')}>
                <div className="flex items-start gap-3">
                  {ok ? (
                    <CheckCircle2 className="mt-0.5 size-4.5 shrink-0 text-accent" />
                  ) : (
                    <XCircle className="mt-0.5 size-4.5 shrink-0 text-danger" />
                  )}
                  <span className="shrink-0 text-sm font-medium leading-relaxed tabular-nums text-muted">Q{i + 1}.</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium"><QuestionText question={q} /></div>
                    <p className="mt-2 text-xs text-muted">
                      Correct: <b className="text-accent">{q.options[q.answer]}</b>
                      {q.picked === null ? (
                        <> · <b className="text-warn">not attempted</b></>
                      ) : (
                        !ok && <> · you chose <b className="text-danger">{q.options[q.picked]}</b></>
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
    </div>
  )
}
