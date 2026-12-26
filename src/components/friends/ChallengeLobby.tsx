import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { ExamPaper } from '@shared/contracts/exams'
import type { Challenge, ChallengeResult } from '@shared/contracts/friends'
import { BackToList } from '@/components/exam/BackToList'
import { unsent } from '@/components/exam/unsent'
import { Button, buttonClass } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Missing, PageHeader, SectionTitle } from '@/components/ui/Page'
import { useApp } from '@/context/AppContext'
import { useChallenges, useNow } from '@/context/ChallengesContext'
import { cn } from '@/lib/cn'
import { OldScore } from './ChallengeOutcome'
import { countdown, dayAndTime, isSoon, stageOf, statusLine, timeLimit } from './challengeState'
import { findPaper, scoreLine, titleOf, type Paper } from './papers'
import { ActionError, LoadError, RowSkeletons } from './Status'
import { useAction, useApi } from './useApi'
import { useChallenge } from './useChallenge'

/** What `/mock-exam?challenge=<id>` shows before the paper starts, or instead of it. It changes by itself. */
export function ChallengeLobby({
  id,
  onStart,
}: {
  id: string
  onStart: (challenge: Challenge, paper: Paper) => void
}) {
  const { data: challenge, error, reload } = useChallenge(id)
  const exams = useApi<ExamPaper[]>('/exams')
  const now = useNow()
  const { rollNo } = useApp().profile
  // Answers, or for a coding round the score that the release before left here.
  const [saved] = useState(() => unsent<ChallengeResult>(rollNo, id))

  if (challenge === undefined || !exams.data) {
    const failed = error ?? exams.error
    const retry = () => Promise.all([reload(), exams.reload()])
    return failed ? <LoadError message={failed} onRetry={retry} /> : <RowSkeletons rows={2} />
  }

  if (!challenge) {
    return (
      <>
        <BackToList inChallenge />
        <Missing
          title="There is no challenge at this address"
          sub="It may have been cancelled, or it belongs to another account."
          to="/friends?tab=challenges"
          action="Go to Challenges"
        />
      </>
    )
  }
  const paper = findPaper(exams.data, challenge.examId)
  if (!paper) {
    return (
      <>
        <BackToList inChallenge />
        <Missing
          title="This paper isn’t on the site"
          sub={`It may have been taken off since. Ask ${challenge.opponent.name} to pick another one.`}
          to="/friends?tab=challenges"
          action="Go to Challenges"
        />
      </>
    )
  }

  const { opponent, mine, theirs, sentByMe, examId } = challenge
  const stage = stageOf(challenge, now)
  const start = () => onStart(challenge, paper)
  const contents =
    paper.kind === 'mcq'
      ? `${paper.exam.questionCount} questions in ${paper.exam.minutes} minutes`
      : `${paper.round.problemIds.length} coding ${paper.round.problemIds.length === 1 ? 'problem' : 'problems'} in ${paper.round.minutes} minutes`

  return (
    <>
      <BackToList inChallenge />
      <PageHeader title={titleOf(paper)} sub={`${contents}.`} />
      {saved && paper.kind === 'mcq' ? (
        <div className="space-y-3 text-sm">
          <p>Your answers are saved in this browser but haven’t been sent yet.</p>
          <Button variant="primary" onClick={start}>Send your answers</Button>
        </div>
      ) : saved && !mine ? (
        <OldScore challenge={challenge} result={saved} />
      ) : (
        <div className="space-y-8">
          <Card className="grid min-h-44 items-center gap-6 p-6 max-lg:grid-cols-1 max-sm:p-5 lg:grid-cols-[minmax(0,1fr)_20rem_minmax(0,1fr)]">
            <Side name="You" note={mine ? scoreLine(examId, mine) : roleOf(challenge, sentByMe)} />
            <div className="flex flex-col items-center gap-2 text-center">
              <Middle challenge={challenge} now={now} start={paper.kind === 'mcq' ? 'Start' : 'Go to the round'} onStart={start} />
            </div>
            <Side
              name={opponent.name}
              note={theirs ? scoreLine(examId, theirs) : stage === 'waiting' ? 'Not finished yet' : roleOf(challenge, !sentByMe)}
              isRight
            />
          </Card>
          <p role="status" className="sr-only">
            {stage === 'upcoming' ? 'Accepted. It starts when the countdown ends.' : statusLine(challenge, now)}
          </p>
          {stage !== 'waiting' && stage !== 'past' && (
            <section>
              <SectionTitle>Before you start</SectionTitle>
              <ul className="list-disc space-y-2 border-t border-line pl-4 pt-4 text-sm marker:text-muted">
                {(stage === 'sent' || stage === 'upcoming') && (
                  <li>You don’t have to wait here. While this site is open, it tells you when you can start.</li>
                )}
                <li>You both get the same {paper.kind === 'mcq' ? 'questions' : 'problems'}, and can each hand in once.</li>
                <li>
                  {paper.kind === 'mcq'
                    ? `Your ${paper.exam.minutes} minutes begin when you press Start, and keep running if you leave.`
                    : `The next page has the rules. Your ${paper.round.minutes} minutes begin when you start the round there.`}
                </li>
                <li>You see each other’s score once you have both finished.</li>
              </ul>
            </section>
          )}
        </div>
      )}
    </>
  )
}

/** What one of the two has done so far. */
function roleOf({ status, startsAt, startsInMins }: Challenge, isSender: boolean) {
  if (isSender) return 'Sent the challenge'
  if (status === 'pending') return 'Not answered yet'
  if (status === 'declined') return 'Declined'
  // The server doesn't say whether an older one was ever accepted.
  if (status === 'expired' && startsInMins === null) return ''
  return startsAt ? 'Accepted' : 'Didn’t answer'
}

function Side({ name, note, isRight }: { name: string; note: string; isRight?: boolean }) {
  return (
    <div className={cn('min-w-0 max-lg:text-center', isRight && 'lg:text-right')}>
      <p className="line-clamp-3 wrap-anywhere text-xl font-semibold">{name}</p>
      <p className="mt-1 text-sm tabular-nums text-muted">{note}</p>
    </div>
  )
}

/** Between the two names: what happens next, or how it ended. */
function Middle({
  challenge,
  now,
  start,
  onStart,
}: {
  challenge: Challenge
  now: number
  start: string
  onStart: () => void
}) {
  const { answer } = useChallenges()
  const { busy, error, run } = useAction(async () => {})
  const stage = stageOf(challenge, now)
  const { id, startsAt, startsInMins, mine, sentByMe, status } = challenge

  if (stage === 'upcoming' && isSoon(startsAt!, now)) {
    return (
      <>
        <p className="text-sm">Starts in</p>
        <p role="timer" className="text-6xl font-semibold tabular-nums">{countdown(startsAt!, now)}</p>
        <p className="text-sm text-muted">
          {startsInMins === null ? `The start time is ${dayAndTime(startsAt!, now)}` : 'The start button appears here'}
        </p>
      </>
    )
  }
  const reply = (verb: 'accept' | 'decline') => {
    // The buttons are about to go, and would take the keyboard's place on the page with them.
    document.getElementById('content')?.focus({ preventScroll: true })
    void run(verb, () => answer(challenge, verb))
  }
  return (
    <>
      {stage === 'ready' ? (
        <Button variant="primary" size="lg" className="max-sm:w-full" onClick={onStart}>{start}</Button>
      ) : (
        <p className="wrap-anywhere text-xl font-semibold text-balance">{statusLine(challenge, now)}</p>
      )}
      {stage === 'answer' && (
        <div className="my-2 flex gap-2">
          <Button variant="primary" disabled={busy !== null} onClick={() => reply('accept')}>Accept</Button>
          <Button disabled={busy !== null} onClick={() => reply('decline')}>Decline</Button>
        </div>
      )}
      <p className="text-sm tabular-nums text-muted">{timeLimit(challenge, now)}</p>
      <ActionError message={error} />
      {stage === 'past' && sentByMe && (status === 'declined' || !startsAt) && (
        <Link to="/friends" className={buttonClass('secondary', 'sm')}>Challenge someone else</Link>
      )}
      {mine && <Link to={`/attempts/${id}`} className={buttonClass('secondary', 'sm')}>Review your answers</Link>}
    </>
  )
}
