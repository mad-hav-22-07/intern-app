import { and, desc, eq } from 'drizzle-orm'
import {
  INTERVIEWS_A_DAY,
  MAX_FOLLOW_UPS,
  MAX_HINT,
  type HintInput,
  type HintReply,
  type InterviewErrorCode,
  type InterviewEvent,
  type InterviewExchange,
  type InterviewReview,
  type InterviewStart,
  type InterviewStatus,
  type StartedInterview,
} from '@shared/contracts/interviews'
import type { Usage } from '../../ai/claude'
import { AiFailure, NO_KEY, logFailure, refusal, type Log, type Voice, type Why } from '../../ai/failure'
import { claimUse, returnUse, usesLeft } from '../../ai/usage'
import { indiaDay } from '../../day'
import type { Db } from '../../db/client'
import { interviews } from '../../db/schema'
import { AppError, badRequest, notFound } from '../../errors'
import { readTurn, toReview } from './check'
import type { Interviewer } from './claude'
import { promptForHint, promptForReview, promptForTurn, type SoFar } from './instructions'
import { drawQuestions, questionsById, roundFor } from './questions'

/** Turns, hints and those sent again. A full round has at most 15 turns. infra/README.md has what this costs. */
export const MAX_CALLS = 36
export const MAX_REVIEWS = 4
/**
 * Bytes of all that was said, since text in other scripts takes more tokens for each character. In English there is
 * room for every answer at its full length.
 */
export const MAX_SAID = 60_000
/** Lambda stops at 45 seconds, so by then nobody is working on it any more. */
export const BUSY_MS = 50_000
const CLOSING = 'That’s all my questions. Your review is next.'

const FIXED = 'You can still take the round with its fixed questions.'
export const TO_STUDENT: Record<Why, string> = {
  off: `The interviewer isn’t switched on yet. ${FIXED}`,
  broken: `The interviewer isn’t working because of a mistake on our side, and trying again won’t help until we fix it. ${FIXED}`,
  spent: `The interviewer has used up its credits, so it stops until they are renewed. ${FIXED}`,
  busy: 'Too many interviews are running at once. Wait a minute, then send this again. It doesn’t count as a turn.',
  unreachable: 'Claude couldn’t be reached. Wait a minute, then send this again. It doesn’t count as a turn.',
  slow: 'The reply took too long and was stopped. Send this again. It doesn’t count as a turn.',
  declined: 'Claude declined to reply to this. Take out anything that isn’t about the question, then send it again. It doesn’t count as a turn.',
  long: 'The reply got too long and was cut off. Send this again. It doesn’t count as a turn.',
  halfway: 'The reply broke off, so we don’t use it. Send this again. It doesn’t count as a turn.',
}
const VOICE: Voice = { code: 'interview', inLog: 'No reply in an interview.', toStudent: TO_STUDENT }

const refuse = (status: number, code: InterviewErrorCode, message: string) => new AppError(status, code, message)
export const closed = () =>
  refuse(
    403,
    'interview_closed',
    'Mock interviews are closed while we work on them. What you wrote stays in this browser, but you can’t open this page again until they’re back, so copy what you need first.',
  )
const inProgress = () => refuse(409, 'interview_in_progress', 'Your last message is still being read. Wait a few seconds, then send this again.')
const outOfStep = () =>
  refuse(409, 'interview_out_of_step', 'This interview went on somewhere else, such as in another tab, so it can’t go on here. Start a new one.')
const dayIsUsed = () =>
  refuse(429, 'daily_limit', `You’ve had all ${INTERVIEWS_A_DAY} interviews with Claude for today. You get ${INTERVIEWS_A_DAY} more after midnight. ${FIXED}`)

export async function statusFor(db: Db, userId: string, interviewer: Interviewer, log: Log): Promise<InterviewStatus> {
  try {
    return {
      on: await interviewer.ready(AbortSignal.timeout(10_000)),
      interviewsLeftToday: await usesLeft(db, userId, 'interviews', INTERVIEWS_A_DAY),
    }
  } catch (error) {
    throw refusal(error, log, VOICE)
  }
}

/** Before anything is counted. */
async function needInterviewer(interviewer: Interviewer, signal: AbortSignal, log: Log) {
  try {
    if (!(await interviewer.ready(signal))) throw new AiFailure(NO_KEY, 'off', false)
  } catch (error) {
    throw refusal(error, log, VOICE)
  }
}

export async function start(
  db: Db,
  userId: string,
  { roundId, role }: InterviewStart,
  interviewer: Interviewer,
  signal: AbortSignal,
  log: Log,
): Promise<StartedInterview> {
  if (roundId === 'q-mental') throw badRequest('Mental maths has no interviewer. Open it from the list of rounds.')
  const round = roundFor(roundId)
  if (!round) throw notFound('Round')
  await needInterviewer(interviewer, signal, log)
  if ((await usesLeft(db, userId, 'interviews', INTERVIEWS_A_DAY)) === 0) throw dayIsUsed()

  const mine = eq(interviews.userId, userId)
  const before = await db
    .select({ ids: interviews.questionIds })
    .from(interviews)
    .where(and(mine, eq(interviews.roundId, roundId)))
    .orderBy(desc(interviews.createdAt))
    .limit(10)
  const questions = drawQuestions(roundId, role, before.flatMap(({ ids }) => ids))
  // This round, opened before and left without an answer. Another one may have an answer half typed in the browser.
  await db.delete(interviews).where(and(mine, eq(interviews.roundId, roundId), eq(interviews.counted, false)))
  const [{ id }] = await db
    .insert(interviews)
    .values({ userId, roundId, questionIds: questions.map((question) => question.id) })
    .returning({ id: interviews.id })
  return { interviewId: id, opening: `${round.opening} ${questions[0].text}`.trim(), questions: questions.length }
}

type Row = typeof interviews.$inferSelect

async function find(db: Db, userId: string, id: string) {
  const [row] = await db
    .select()
    .from(interviews)
    .where(and(eq(interviews.id, id), eq(interviews.userId, userId)))
  const round = row && roundFor(row.roundId)
  if (!round) throw notFound('Interview')
  const questions = questionsById(row.questionIds)
  if (!questions) throw outOfStep()
  return { row, round, questions }
}

/** A turn that is let in leaves an interview that its hints and its review can still read. */
function needRoom(exchanges: InterviewExchange[]) {
  const said = exchanges.map(({ asked, hint, answer }) => asked + (hint ?? '') + answer).join('')
  if (Buffer.byteLength(said) <= MAX_SAID) return
  throw refuse(
    413,
    'interview_full',
    'The interviewer can’t take in more than this in one interview, so this answer doesn’t fit. Shorten it and send it again, or get your review without it.',
  )
}

const isBusy = ({ busyUntil }: Row) => busyUntil !== null && busyUntil > new Date()

type Claim = {
  /** Gives the interview free again. False if a newer request has it, and then `changes` are not kept. */
  finish: (changes?: Partial<Pick<Row, 'path' | 'over'>>) => Promise<boolean>
  /** As if it had never been sent. */
  giveBack: () => Promise<void>
}

/** Lets one request at a time through to Claude, and counts it before it costs anything. */
async function claim(db: Db, userId: string, row: Row, kind: 'turn' | 'review'): Promise<Claim> {
  if (isBusy(row)) throw inProgress()
  if (kind === 'review' && row.reviews >= MAX_REVIEWS) {
    throw refuse(429, 'interview_reviews_used', `This interview has been reviewed ${MAX_REVIEWS} times, which is all it gets. Start a new one.`)
  }
  if (kind === 'turn' && row.calls >= MAX_CALLS) {
    throw refuse(429, 'interview_full', 'This interview has reached its limit of answers and hints. End it to get your review.')
  }
  const day = indiaDay()
  const call = row.calls + 1
  const reviews = row.reviews + (kind === 'review' ? 1 : 0)
  const theirs = and(eq(interviews.id, row.id), eq(interviews.userId, userId))
  /** One statement, so of all requests that have read the same row only one passes. */
  const take = async (tx: Db) => {
    const taken = await tx
      .update(interviews)
      .set({ calls: call, reviews, counted: true, busyUntil: new Date(Date.now() + BUSY_MS) })
      .where(and(theirs, eq(interviews.calls, row.calls)))
      .returning({ id: interviews.id })
    if (!taken.length) throw inProgress()
  }
  if (row.counted) await take(db)
  else {
    await db.transaction(async (tx) => {
      await take(tx)
      if ((await claimUse(tx, userId, day, 'interviews', INTERVIEWS_A_DAY)) === null) throw dayIsUsed()
    })
  }

  const release = (tx: Db, changes: Partial<Row>) =>
    tx
      .update(interviews)
      .set({ ...changes, busyUntil: null })
      .where(and(theirs, eq(interviews.calls, call)))
      .returning({ id: interviews.id })
  return {
    finish: async (changes = {}) => (await release(db, changes)).length > 0,
    giveBack: () =>
      db.transaction(async (tx) => {
        const released = await release(tx, { calls: row.calls, reviews: row.reviews, counted: row.counted })
        if (released.length && !row.counted) await returnUse(tx, userId, day, 'interviews', INTERVIEWS_A_DAY)
      }),
  }
}

/** After a failure. What Claude may have worked on stays counted, or a student could send what fails without end. */
const settle = async ({ finish, giveBack }: Claim, error: unknown) => {
  if (error instanceof AiFailure && !error.mayHaveCost) await giveBack()
  else await finish()
}

const isOver = () => refuse(409, 'interview_over', 'This round is finished. Only its review is left.')

/** Whether the question that was asked last can have another follow-up. */
export const mayFollowUp = (path: number[]) => path.filter((question) => question === path.at(-1)).length <= MAX_FOLLOW_UPS

/** The interviewer's next line. Refuses with an error before anything is sent, or gives the events of the reply. */
export async function turn(
  db: Db,
  userId: string,
  id: string,
  exchanges: InterviewExchange[],
  interviewer: Interviewer,
  signal: AbortSignal,
  log: Log,
): Promise<AsyncGenerator<InterviewEvent>> {
  const { row, round, questions } = await find(db, userId, id)
  const lines = row.path.length
  const answers = exchanges.length
  if (row.reviews || (row.over && answers > lines)) throw isOver()
  // The turn before can be sent again, because its reply may have got lost and we keep no copy.
  if (answers !== lines && (row.over || answers !== lines - 1)) throw outOfStep()
  needRoom(exchanges)

  const path = row.path.slice(0, answers)
  const question = path[answers - 1]
  const mayPush = mayFollowUp(path)
  const isLast = question === questions.length

  if (isLast && !mayPush) {
    if (isBusy(row)) throw inProgress()
    const closed = await db
      .update(interviews)
      .set({ path, over: true })
      .where(and(eq(interviews.id, id), eq(interviews.userId, userId), eq(interviews.calls, row.calls)))
      .returning({ id: interviews.id })
    if (!closed.length) throw inProgress()
    return (async function* (): AsyncGenerator<InterviewEvent> {
      yield { type: 'text', text: CLOSING }
      yield { type: 'done', next: null }
    })()
  }

  await needInterviewer(interviewer, signal, log)
  const claimed = await claim(db, userId, row, 'turn')

  return (async function* (): AsyncGenerator<InterviewEvent> {
    let settled = false
    const pieces = readTurn(interviewer.say(promptForTurn({ round, questions, path, exchanges }), signal), mayPush)
    try {
      let next = await pieces.next()
      for (; !next.done; next = await pieces.next()) yield { type: 'text', text: next.value }
      const { push, line, end: usage } = next.value
      if (push && !line) throw new AiFailure('The interviewer’s line was empty.', 'halfway', true)
      if (!push) yield { type: 'text', text: isLast ? CLOSING : `${line} ${questions[question].text}`.trim() }

      const over = !push && isLast
      const nextPath = over ? path : [...path, push ? question : question + 1]
      settled = true
      if (!(await claimed.finish({ path: nextPath, over }))) throw new AiFailure('The reply came after its time.', 'slow', true)
      log.info({ usage }, push ? 'The interviewer asked a follow-up' : 'The interviewer moved on')
      const followUp = nextPath.filter((number) => number === nextPath.at(-1)).length - 1
      yield { type: 'done', next: over ? null : { question: nextPath.at(-1)!, followUp } }
    } catch (error) {
      if (!settled) await settle(claimed, error)
      settled = true
      if (error instanceof AiFailure) {
        logFailure(error, log, VOICE)
        yield { type: 'failed', code: `interview_${error.why}`, message: TO_STUDENT[error.why] }
      } else {
        log.error({ err: error }, 'An interview failed on our side')
        yield { type: 'failed', code: 'interview_halfway', message: TO_STUDENT.halfway }
      }
    } finally {
      // The student closed the page halfway.
      if (!settled) await Promise.all([claimed.finish(), pieces.return(undefined as never)])
    }
  })()
}

/** Asks for something that comes whole, and counts it. */
async function ask<T>(claimed: Claim, log: Log, work: () => Promise<{ value: T; usage: Usage }>, message: string): Promise<T> {
  try {
    const { value, usage } = await work()
    await claimed.finish()
    log.info({ usage }, message)
    return value
  } catch (error) {
    await settle(claimed, error)
    throw refusal(error, log, VOICE)
  }
}

export async function hint(
  db: Db,
  userId: string,
  id: string,
  { exchanges, asked }: HintInput,
  interviewer: Interviewer,
  signal: AbortSignal,
  log: Log,
): Promise<HintReply> {
  const { row, round, questions } = await find(db, userId, id)
  if (row.reviews || row.over) throw isOver()
  // One line back if the reply to the last answer got lost, as for a turn.
  const path = row.path.slice(0, exchanges.length + 1)
  if (exchanges.length > row.path.length - 1 || exchanges.length < row.path.length - 2) throw outOfStep()
  needRoom(exchanges)
  const { notes } = questions[path.at(-1)! - 1]
  // Ours is on the question itself. It was checked, and costs nothing.
  if (path.at(-1) !== path.at(-2) && notes.hint) return { hint: notes.hint.slice(0, MAX_HINT) }

  await needInterviewer(interviewer, signal, log)
  const claimed = await claim(db, userId, row, 'turn')
  const work = () => hintFrom(interviewer, { round, questions, path, exchanges }, asked, signal)
  return { hint: await ask(claimed, log, work, 'The interviewer gave a hint') }
}

export async function hintFrom(interviewer: Interviewer, sofar: SoFar, asked: string, signal: AbortSignal) {
  const pieces = interviewer.say(promptForHint(sofar, asked), signal)
  let text = ''
  for (;;) {
    const { done, value } = await pieces.next()
    if (done) {
      const line = text.trim().split('\n', 1)[0].slice(0, MAX_HINT)
      if (!line) throw new AiFailure('The hint was empty.', 'halfway', true)
      return { value: line, usage: value }
    }
    text += value
  }
}

export async function reviewOf(interviewer: Interviewer, sofar: SoFar, signal: AbortSignal) {
  const asked = [...new Set(sofar.path.slice(0, sofar.exchanges.length))]
  const { reply, usage } = await interviewer.review(asked, promptForReview(sofar), signal)
  const value = toReview(sofar, reply)
  if (!value) throw new AiFailure('Nothing in the review was about words that are in the answers.', 'halfway', true)
  return { value, usage }
}

/** From the first one on, the interview takes no more answers, because the review has the right ones in it. */
export async function review(
  db: Db,
  userId: string,
  id: string,
  exchanges: InterviewExchange[],
  interviewer: Interviewer,
  signal: AbortSignal,
  log: Log,
): Promise<InterviewReview> {
  const { row, round, questions } = await find(db, userId, id)
  if (exchanges.length > row.path.length) throw outOfStep()
  needRoom(exchanges)
  await needInterviewer(interviewer, signal, log)
  const claimed = await claim(db, userId, row, 'review')
  return ask(claimed, log, () => reviewOf(interviewer, { round, questions, path: row.path, exchanges }, signal), 'An interview was reviewed')
}
