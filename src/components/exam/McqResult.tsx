import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import type { ExamPaper, ExamResult, ExamSubmission } from '@shared/contracts/exams'
import { ChallengeStanding } from '@/components/friends/ChallengeOutcome'
import { duration } from '@/components/friends/papers'
import { Button } from '@/components/ui/Button'
import { PageHeader } from '@/components/ui/Page'
import { useApp } from '@/context/AppContext'
import { useChallenges } from '@/context/ChallengesContext'
import { BackToList } from './BackToList'
import { QuestionReview } from './QuestionReview'
import { Score } from './ReviewFrame'
import { SavedNote } from './SavedNote'
import { forgetUnsent, useSend } from './unsent'

/** Sends the answers to be marked, then shows the score and every question's explanation. */
export function McqResult({ paper, submission }: { paper: ExamPaper; submission: ExamSubmission }) {
  const { profile, logActivity } = useApp()
  const { refresh } = useChallenges()
  const { reply, error, canRetry, send } = useSend<ExamResult>(`/exams/${paper.id}/submit`, submission, () => {
    forgetUnsent(profile.rollNo, submission.challengeId ?? paper.id)
    if (submission.challengeId) void refresh()
  })
  // Not at the end of the paper, when the connection may be down. A paper refused for good still counts.
  const settled = reply !== null || (error !== undefined && !canRetry)
  useEffect(() => {
    if (settled) logActivity('mock-exam')
  }, [settled, logActivity])

  const top = (
    <>
      <BackToList inChallenge={submission.challengeId !== undefined} />
      <PageHeader title={paper.title} sub={reply ? 'Your result, and every question with its answer.' : undefined} />
    </>
  )

  if (!reply) {
    return (
      <>
        {top}
        <div className="max-w-xl space-y-3 text-sm">
          <p role="status">{error ?? 'Marking your answers'}</p>
          {canRetry && (
            <>
              <p className="text-muted">Your answers are saved in this browser until they go through.</p>
              <Button variant="primary" onClick={send}>Send again</Button>
            </>
          )}
        </div>
      </>
    )
  }

  const { score, total, durationSecs, review, challenge } = reply
  const blank = review.filter((q) => q.picked === null).length
  return (
    <>
      {top}
      <div className="mb-8 space-y-3">
        {challenge && <ChallengeStanding challenge={challenge} />}
        <SavedNote role={paper.role} />
        {paper.role === 'consult' && (
          <p className="text-sm">
            Next,{' '}
            <Link to="/practice?type=cases&topic=Guesstimate" className="link">
              work through a full guesstimate
            </Link>
            , with follow-up questions and no clock.
          </p>
        )}
      </div>
      <QuestionReview
        questions={review}
        score={
          <Score
            score={score}
            total={total}
            unit="questions right"
            facts={[
              ['Correct', `${score}`],
              ['Wrong', `${total - blank - score}`],
              ['Not attempted', `${blank}`],
              ['Time taken', `${duration(durationSecs)} of ${paper.minutes}m`],
            ]}
          />
        }
      />
    </>
  )
}
