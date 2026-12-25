import type { CaseFeedback, FeedbackInput, FeedbackReply, FeedbackStatus } from '@shared/contracts/feedback'
import { CASES, caseTexts } from '@/data/cases'
import { AiFailure, type Why } from '../../ai/failure'
import { claimUse, returnUse, usesLeft } from '../../ai/usage'
import { indiaDay } from '../../day'
import type { Db } from '../../db/client'
import { AppError, notFound } from '../../errors'
import { toFeedback } from './check'
import type { Marker, Usage } from './claude'
import { caseAsShown, promptFor, type Prompt } from './instructions'

type LogLine = (details: object, message: string) => void
type Log = { info: LogLine; error: LogLine }

export const DAILY_LIMIT = 10
/** A failed check gives the student theirs back, but may have cost us, so these run out as well. */
export const MAX_FAILED = 10

const CASE_STILL_WORKS = 'You can still work through the case and compare with our solution.'
/** What the student reads. Each says what happened and what to do next. */
export const TO_STUDENT: Record<Why, string> = {
  off: `Checking answers isn’t switched on yet. ${CASE_STILL_WORKS}`,
  broken: `Checking answers isn’t working because of a mistake on our side, and trying again won’t help until we fix it. ${CASE_STILL_WORKS}`,
  spent: `Checking answers has used up its credits, so it stops until they are renewed. ${CASE_STILL_WORKS}`,
  busy: 'Too many answers are being checked at once. Wait a minute, then press Check my answer again.',
  unreachable: 'Claude couldn’t be reached. Wait a minute, then press Check my answer again.',
  slow: 'The check took too long and was stopped. Press Check my answer again. It doesn’t count toward today’s limit.',
  declined: 'Claude declined to check this answer. Take out anything that isn’t about the case, then press Check my answer again. It doesn’t count toward today’s limit.',
  long: 'The feedback got too long and was cut off. Shorten your answer, then press Check my answer again. It doesn’t count toward today’s limit.',
  halfway: 'The feedback came back incomplete, so we don’t show it. Press Check my answer again. It doesn’t count toward today’s limit.',
}

async function findCase(caseId: string) {
  const item = CASES.find((c) => c.id === caseId)
  if (!item) throw notFound('Case')
  return { item, text: (await caseTexts(item.kind))[caseId] }
}

export async function promptForCase({ caseId, answer, solutionOpened }: FeedbackInput): Promise<Prompt> {
  const { item, text } = await findCase(caseId)
  return promptFor(item, text, answer, solutionOpened)
}

/** The feedback on one answer. Throws an `AiFailure` when there is none. */
export async function checkAnswer(
  marker: Marker,
  input: FeedbackInput,
  signal: AbortSignal,
): Promise<{ feedback: CaseFeedback; usage: Usage }> {
  const { item, text } = await findCase(input.caseId)
  const { reply, usage } = await marker.mark(item.kind, await promptForCase(input), signal)
  const feedback = toFeedback(item.kind, caseAsShown(text), input.answer, reply)
  if (!feedback) throw new AiFailure('Nothing in the feedback was about words that are in the answer.', 'halfway', true)
  return { feedback, usage }
}

function refusal(error: AiFailure, log: Log): AppError {
  log.error(error.details, `No feedback on a case. ${error.message}`)
  return new AppError(503, `feedback_${error.why}`, TO_STUDENT[error.why])
}

export async function statusFor(db: Db, userId: string, marker: Marker, log: Log): Promise<FeedbackStatus> {
  try {
    return {
      on: await marker.ready(AbortSignal.timeout(10_000)),
      checksLeftToday: await usesLeft(db, userId, 'checks', DAILY_LIMIT),
    }
  } catch (error) {
    throw error instanceof AiFailure ? refusal(error, log) : error
  }
}

export async function giveFeedback(
  db: Db,
  userId: string,
  input: FeedbackInput,
  marker: Marker,
  signal: AbortSignal,
  log: Log,
): Promise<FeedbackReply> {
  await findCase(input.caseId)
  const day = indiaDay()
  if ((await usesLeft(db, userId, 'failedChecks', MAX_FAILED)) === 0) {
    throw new AppError(429, 'too_many_failed', `Checking failed ${MAX_FAILED} times for you today, so it is off until midnight. ${CASE_STILL_WORKS}`)
  }
  const checksLeftToday = await claimUse(db, userId, day, 'checks', DAILY_LIMIT)
  if (checksLeftToday === null) {
    throw new AppError(429, 'daily_limit', `You’ve had all ${DAILY_LIMIT} answers checked for today. You get ${DAILY_LIMIT} more after midnight.`)
  }
  try {
    const { feedback, usage } = await checkAnswer(marker, input, signal)
    log.info({ usage }, 'An answer to a case was checked')
    return { feedback, checksLeftToday }
  } catch (error) {
    await returnUse(db, userId, day, 'checks', DAILY_LIMIT)
    if (!(error instanceof AiFailure)) throw error
    if (error.mayHaveCost) await claimUse(db, userId, day, 'failedChecks', MAX_FAILED)
    throw refusal(error, log)
  }
}
