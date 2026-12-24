import { isDeepStrictEqual } from 'node:util'
import { and, desc, eq, inArray, isNull, or, sql, type SQL } from 'drizzle-orm'
import {
  MAX_ATTEMPTS,
  type Attempt,
  type AttemptSummary,
  type RoundProblem,
  type RoundSubmission,
  type SavedRound,
} from '@shared/contracts/attempts'
import type { ExamReview } from '@shared/contracts/exams'
import type { Db } from '../../db/client'
import { attempts, challengeResults, challenges, users } from '../../db/schema'
import { badRequest, conflict, notFound } from '../../errors'
import { availablePapers, draw, fingerprint, PAPERS } from '../exams/papers'
import { checkNotChallenge, getChallengeToFinish, submitResult } from '../friends/service'
import { BEFORE_ATTEMPTS } from './beforeAttempts'

type Item = ExamReview | RoundProblem

/** What the student did, without what our questions say, which may be corrected between two tries. */
const didOf = (items: Item[]) =>
  items.map((i) => ('problemId' in i ? [i.problemId, i.submitted?.lang, i.submitted?.code, i.passed] : i.picked))

/** Saving the same attempt again is a retry and does nothing. A different one under its id is refused. */
export async function saveAttempt(tx: Db, me: string, attempt: Omit<typeof attempts.$inferInsert, 'userId'>) {
  const [added] = await tx
    .insert(attempts)
    .values({ ...attempt, userId: me })
    .onConflictDoNothing()
    .returning({ id: attempts.id })
  if (!added) {
    const saved = await readItems(tx, me, attempt.id)
    if (!isDeepStrictEqual(didOf(saved.map((row) => row.item)), didOf(attempt.items))) {
      throw conflict('You’ve already handed this in, and it can’t be changed. It’s in My attempts.')
    }
    return
  }
  // Refusing one more, as `limitRows` does, would lose a finished paper. So the oldest goes.
  const tooOld = tx
    .select({ id: attempts.id })
    .from(attempts)
    .where(eq(attempts.userId, me))
    .orderBy(desc(attempts.finishedAt), desc(attempts.id))
    .offset(MAX_ATTEMPTS)
  await tx.delete(attempts).where(and(eq(attempts.userId, me), inArray(attempts.id, tooOld)))
}

/** Coding rounds are judged in the browser. The server marks every other paper itself, in `/exams`. */
export async function submitRound(db: Db, me: string, round: RoundSubmission): Promise<SavedRound> {
  const { id, inChallenge, problems, finishedAt, ...rest } = round
  if (PAPERS.some((p) => p.id === round.paperId)) {
    throw badRequest('The server marks this paper. Take it on the Mock exams page.')
  }
  if (!inChallenge) await checkNotChallenge(db, me, id)
  const found = inChallenge ? await getChallengeToFinish(db, me, id) : null
  if (found && found.examId !== round.paperId) throw badRequest('This challenge is for a different paper.')

  const sum = (key: 'passed' | 'total') => problems.reduce((n, p) => n + p[key], 0)
  const result = { score: sum('passed'), total: sum('total'), durationSecs: round.durationSecs }
  // A laptop's clock can be ahead.
  const finished = finishedAt && new Date(Math.min(Date.parse(finishedAt), Date.now()))
  return db.transaction(async (tx) => {
    const challenge = found && (await submitResult(tx, me, found, result))
    await saveAttempt(tx, me, {
      ...rest,
      ...result,
      id,
      kind: 'coding',
      items: problems,
      finishedAt: finished || undefined,
    })
    return { challenge }
  })
}

/** Joins `users` to the other student in one of my challenges. */
const opponentIn = (me: string) =>
  or(
    and(eq(challenges.challengerId, me), eq(users.id, challenges.opponentId)),
    and(eq(challenges.opponentId, me), eq(users.id, challenges.challengerId)),
  )

const summary = {
  id: attempts.id,
  kind: attempts.kind,
  paperId: attempts.paperId,
  title: attempts.title,
  role: attempts.role,
  minutes: attempts.minutes,
  score: attempts.score,
  total: attempts.total,
  durationSecs: attempts.durationSecs,
  finishedAt: attempts.finishedAt,
  opponent: users.name,
}

/** One row for each question or problem, because Aurora refuses a row over 64 KB. */
const readItems = (db: Db, me: string, id: string) =>
  db
    .select({
      ...summary,
      item: sql`jsonb_array_elements(${attempts.items})::text`.mapWith((text): Item => JSON.parse(text)),
    })
    .from(attempts)
    .leftJoin(challenges, eq(challenges.id, attempts.id))
    .leftJoin(users, opponentIn(me))
    .where(and(eq(attempts.userId, me), eq(attempts.id, id)))

/** My challenge results that have no attempt, from before those were saved or from beyond the newest 200. */
async function onlyScores(db: Db, me: string, where?: SQL): Promise<AttemptSummary[]> {
  const rows = await db
    .select({
      id: challenges.id,
      paperId: challenges.examId,
      score: challengeResults.score,
      total: challengeResults.total,
      durationSecs: challengeResults.durationSecs,
      finishedAt: challengeResults.createdAt,
      opponent: users.name,
    })
    .from(challengeResults)
    .innerJoin(challenges, eq(challenges.id, challengeResults.challengeId))
    .innerJoin(users, opponentIn(me))
    .leftJoin(attempts, and(eq(attempts.userId, me), eq(attempts.id, challenges.id)))
    .where(and(eq(challengeResults.userId, me), isNull(attempts.id), where))
    .orderBy(desc(challengeResults.createdAt))
    .limit(MAX_ATTEMPTS)
  return rows.map((row) => {
    const paper = PAPERS.find((p) => p.id === row.paperId)
    return {
      ...row,
      kind: paper ? 'mcq' : 'coding',
      title: paper?.title ?? null,
      role: paper?.role ?? null,
      minutes: paper?.minutes ?? null,
      finishedAt: row.finishedAt.toISOString(),
      saved: false,
    }
  })
}

export async function listAttempts(db: Db, me: string): Promise<AttemptSummary[]> {
  const [saved, scores] = await Promise.all([
    db
      .select(summary)
      .from(attempts)
      .leftJoin(challenges, eq(challenges.id, attempts.id))
      .leftJoin(users, opponentIn(me))
      .where(eq(attempts.userId, me))
      .orderBy(desc(attempts.finishedAt), desc(attempts.id))
      .limit(MAX_ATTEMPTS),
    onlyScores(db, me),
  ])
  return [...saved.map((row) => ({ ...row, finishedAt: row.finishedAt.toISOString(), saved: true })), ...scores]
    .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))
    .slice(0, MAX_ATTEMPTS)
}

/** The id of a challenge I haven't finished gets the same answer as one that doesn't exist. */
export async function getAttempt(db: Db, me: string, id: string): Promise<Attempt> {
  const rows = await readItems(db, me, id)
  if (rows.length) {
    const { item: _, ...first } = rows[0]
    const items = rows.map((row) => row.item)
    return {
      ...first,
      finishedAt: first.finishedAt.toISOString(),
      saved: true,
      questions: items.filter((i): i is ExamReview => !('problemId' in i)),
      problems: items.filter((i) => 'problemId' in i),
    }
  }

  const [score] = await onlyScores(db, me, eq(challenges.id, id))
  if (!score) throw notFound('Attempt')
  return { ...score, questions: drawAgain(score), problems: [] }
}

/** Nothing if the paper isn't the one that challenge had, as far as we can tell. */
function drawAgain({ id, paperId, total }: AttemptSummary) {
  const paper = availablePapers.find((p) => p.id === paperId)
  if (!paper || fingerprint(paper) !== BEFORE_ATTEMPTS[paperId]) return []
  const questions = draw(paper, id, true)
  return questions.length === total ? questions : []
}
