import { and, count, desc, eq, gt, gte, ilike, inArray, isNotNull, lt, ne, or, sql, type SQL } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { Person } from '@shared/contracts/common'
import {
  FRIEND_WEEKS,
  type Challenge,
  type ChallengeInput,
  type ChallengeResult,
  type ChallengeUpdates,
  type Friend,
  type FriendProfile,
  type FriendRequest,
  type FriendsOverview,
  type LeaderboardRow,
  type PersonResult,
} from '@shared/contracts/friends'
import { PROBLEM_IDS } from '@shared/problemIds'
import { bestStreak, currentStreak, shiftDay } from '@shared/streak'
import { indiaDay } from '../../day'
import type { Db } from '../../db/client'
import { activityDays, challengeResults, challenges, friendships, peopleSearches, progressItems, users } from '../../db/schema'
import { AppError, badRequest, conflict, forbidden, notFound } from '../../errors'
import { DAY_MS, HOUR_MS, limitRows } from '../../limits'
import { PAPERS } from '../exams/papers'

/** What one day can add to the week's total, because the browser can tick anything. */
const MAX_A_DAY = 50
const MAX_WAITING = 50
/** Low enough that copying the whole batch out takes hours. */
const SEARCHES_AN_HOUR = 100
/** From one student to the same friend. The list shows 100, so more would hide everyone else's. */
const MAX_OPEN = 5

/** Nobody can begin a challenge more than 24 hours after its start time, or accept one 24 hours after it was sent. */
const closeTime = (startsAt: Date) => new Date(startsAt.getTime() + DAY_MS)

/** How long after that a result still counts. The longest round takes two hours. */
const HAND_IN_MS = 3 * HOUR_MS

/** Long enough to try again after the site gives up on a reply, which takes 40 seconds. */
const RETRY_MS = 2 * 60_000

const person = {
  id: users.id,
  name: users.name,
  rollNo: users.rollNo,
  branch: users.branch,
  targetRoles: users.targetRoles,
}

const between = (a: string, b: string) =>
  or(
    and(eq(friendships.requesterId, a), eq(friendships.addresseeId, b)),
    and(eq(friendships.requesterId, b), eq(friendships.addresseeId, a)),
  )

/** Joins `users` to the other student in each of my friendship rows. */
const otherStudent = (me: string) =>
  or(
    and(eq(friendships.requesterId, me), eq(users.id, friendships.addresseeId)),
    and(eq(friendships.addresseeId, me), eq(users.id, friendships.requesterId)),
  )

/** Every friend and pending request, in name order. */
const connections = (db: Db, me: string) =>
  db
    .select({
      person,
      id: friendships.id,
      status: friendships.status,
      requesterId: friendships.requesterId,
      createdAt: friendships.createdAt,
    })
    .from(friendships)
    .innerJoin(users, otherStudent(me))
    .orderBy(users.name, users.rollNo)

async function withStats(db: Db, people: Person[]): Promise<Friend[]> {
  if (!people.length) return []
  const ids = people.map((p) => p.id)
  const today = indiaDay()
  const [activity, solved] = await Promise.all([
    db
      .select({
        userId: activityDays.userId,
        // One string per student, because the Data API caps a response at 1 MB.
        days: sql<string>`string_agg(${activityDays.day}::text, ',')`,
        weekCount: sql`coalesce(sum(least(${activityDays.count}, ${sql.raw(String(MAX_A_DAY))})) filter (where ${gte(activityDays.day, shiftDay(today, -6))}), 0)`.mapWith(Number),
      })
      .from(activityDays)
      .where(and(inArray(activityDays.userId, ids), gt(activityDays.count, 0)))
      .groupBy(activityDays.userId),
    db
      .select({ userId: progressItems.userId, solved: count() })
      .from(progressItems)
      .where(
        and(
          inArray(progressItems.userId, ids),
          eq(progressItems.kind, 'problem'),
          inArray(progressItems.itemId, PROBLEM_IDS),
        ),
      )
      .groupBy(progressItems.userId),
  ])
  const activityOf = new Map(activity.map((a) => [a.userId, a]))
  const solvedOf = new Map(solved.map((s) => [s.userId, s.solved]))
  return people.map((p) => {
    const mine = activityOf.get(p.id)
    return {
      ...p,
      streak: currentStreak(mine?.days.split(',') ?? [], today),
      weekCount: mine?.weekCount ?? 0,
      solved: solvedOf.get(p.id) ?? 0,
    }
  })
}

export async function getOverview(db: Db, me: string): Promise<FriendsOverview> {
  const rows = await connections(db, me)
  const pending = rows.filter((r) => r.status === 'pending')
  const request = (r: (typeof rows)[number]): FriendRequest => ({
    id: r.id,
    person: r.person,
    createdAt: r.createdAt.toISOString(),
  })
  return {
    friends: await withStats(db, rows.filter((r) => r.status === 'accepted').map((r) => r.person)),
    incoming: pending.filter((r) => r.requesterId !== me).map(request),
    outgoing: pending.filter((r) => r.requesterId === me).map(request),
  }
}

export async function searchPeople(db: Db, me: string, q: string): Promise<PersonResult[]> {
  const hour = new Date(Math.floor(Date.now() / HOUR_MS) * HOUR_MS)
  const sameHour = eq(peopleSearches.hour, hour)
  const [counted] = await db
    .insert(peopleSearches)
    .values({ userId: me, hour, count: 1 })
    .onConflictDoUpdate({
      target: peopleSearches.userId,
      set: { hour, count: sql`case when ${sameHour} then ${peopleSearches.count} + 1 else 1 end` },
      setWhere: or(ne(peopleSearches.hour, hour), lt(peopleSearches.count, SEARCHES_AN_HOUR)),
    })
    .returning({ count: peopleSearches.count })
  if (!counted) throw new AppError(429, 'too_many_requests', 'Too many searches. Try again in an hour.')

  const pattern = `%${q.replace(/[\\%_]/g, '\\$&')}%`
  const rows = await db
    .select({ person, status: friendships.status, requesterId: friendships.requesterId })
    .from(users)
    .leftJoin(friendships, otherStudent(me))
    .where(and(ne(users.id, me), or(ilike(users.name, pattern), ilike(users.rollNo, pattern))))
    .orderBy(users.name, users.rollNo)
    .limit(20)
  return rows.map((r) => ({
    ...r.person,
    relation:
      r.status === null
        ? 'none'
        : r.status === 'accepted'
          ? 'friend'
          : r.requesterId === me
            ? 'outgoing'
            : 'incoming',
  }))
}

/** Safe to repeat. If they had already asked me, this accepts their request. */
export async function sendRequest(db: Db, me: string, userId: string): Promise<FriendRequest> {
  if (userId === me) throw badRequest('You can’t add yourself.')
  const [them] = await db.select(person).from(users).where(eq(users.id, userId))
  if (!them) throw notFound('Student')

  const created = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(friendships)
      .values({ requesterId: me, addresseeId: userId })
      .onConflictDoNothing()
      .returning()
    if (row) {
      await limitRows(tx, me, {
        table: friendships,
        mine: and(eq(friendships.requesterId, me), eq(friendships.status, 'pending')),
        max: MAX_WAITING,
        message: `${MAX_WAITING} of your requests are still waiting for an answer. Cancel one to send another.`,
      })
    }
    return row
  })
  const [accepted] = created
    ? []
    : await db
        .update(friendships)
        .set({ status: 'accepted', acceptedAt: new Date() })
        .where(
          and(
            eq(friendships.requesterId, userId),
            eq(friendships.addresseeId, me),
            eq(friendships.status, 'pending'),
          ),
        )
        .returning()
  const row = created ?? accepted ?? (await db.select().from(friendships).where(between(me, userId)))[0]
  if (!row) throw conflict('They just withdrew their request. Try again.')
  return { id: row.id, person: them, createdAt: row.createdAt.toISOString() }
}

export async function acceptRequest(db: Db, me: string, id: string) {
  const rows = await db
    .update(friendships)
    .set({ status: 'accepted', acceptedAt: sql`coalesce(${friendships.acceptedAt}, now())` })
    .where(and(eq(friendships.id, id), eq(friendships.addresseeId, me)))
    .returning({ id: friendships.id })
  if (!rows.length) throw notFound('Request')
}

export async function dropRequest(db: Db, me: string, id: string) {
  const rows = await db
    .delete(friendships)
    .where(
      and(
        eq(friendships.id, id),
        eq(friendships.status, 'pending'),
        or(eq(friendships.requesterId, me), eq(friendships.addresseeId, me)),
      ),
    )
    .returning({ id: friendships.id })
  if (!rows.length) throw notFound('Request')
}

/** Also withdraws challenges between the two that nobody has answered. */
export async function removeFriend(db: Db, me: string, userId: string) {
  await db.transaction(async (tx) => {
    const rows = await tx
      .delete(friendships)
      .where(and(between(me, userId), eq(friendships.status, 'accepted')))
      .returning({ id: friendships.id })
    if (!rows.length) throw notFound('Friend')
    await tx
      .delete(challenges)
      .where(
        and(
          eq(challenges.status, 'pending'),
          or(
            and(eq(challenges.challengerId, me), eq(challenges.opponentId, userId)),
            and(eq(challenges.challengerId, userId), eq(challenges.opponentId, me)),
          ),
        ),
      )
  })
}

export async function getLeaderboard(db: Db, me: Person, range: 'week' | 'all'): Promise<LeaderboardRow[]> {
  const friends = (await connections(db, me.id)).filter((r) => r.status === 'accepted').map((r) => r.person)
  const rankedBy = range === 'week' ? 'weekCount' : 'solved'
  const rows = await withStats(db, [me, ...friends])
  rows.sort((a, b) => b[rankedBy] - a[rankedBy] || a.name.localeCompare(b.name))
  return rows.map((row) => ({
    ...row,
    rank: rows.findIndex((r) => r[rankedBy] === row[rankedBy]) + 1,
    isMe: row.id === me.id,
  }))
}

const myResult = alias(challengeResults, 'my_result')
const theirResult = alias(challengeResults, 'their_result')

/** `finished` and `expired` are worked out here. The table only stores the opponent's answer. */
async function loadChallenges(db: Db, me: string, where?: SQL, extraMs = 0): Promise<Challenge[]> {
  const rows = await db
    .select({ challenge: challenges, opponent: person, mine: myResult, theirs: theirResult })
    .from(challenges)
    .innerJoin(
      users,
      or(
        and(eq(challenges.challengerId, me), eq(users.id, challenges.opponentId)),
        and(eq(challenges.opponentId, me), eq(users.id, challenges.challengerId)),
      ),
    )
    .leftJoin(myResult, and(eq(myResult.challengeId, challenges.id), eq(myResult.userId, me)))
    .leftJoin(theirResult, and(eq(theirResult.challengeId, challenges.id), eq(theirResult.userId, users.id)))
    .where(where)
    .orderBy(desc(challenges.startsAt))
    .limit(100)
  return rows.map(({ challenge: c, opponent, mine, theirs }) => {
    const finished = Boolean(mine && theirs)
    const closesAt = closeTime(c.startsAt)
    const hasStart = c.startsInMins === null || c.status === 'accepted'
    const expired = Date.now() >= closesAt.getTime() + extraMs
    return {
      id: c.id,
      opponent,
      sentByMe: c.challengerId === me,
      examId: c.examId,
      startsInMins: c.startsInMins,
      startsAt: hasStart ? c.startsAt.toISOString() : null,
      closesAt: closesAt.toISOString(),
      status: finished ? 'finished' : c.status !== 'declined' && expired ? 'expired' : c.status,
      mine,
      theirs: finished ? theirs : null,
    }
  })
}

export const listChallenges = (db: Db, me: string) => loadChallenges(db, me)

/** Nothing about a challenge changes more than 27 hours after `startsAt`, so two days also covers how it ended. */
export async function getChallengeUpdates(db: Db, me: string): Promise<ChallengeUpdates> {
  const [found, [requests]] = await Promise.all([
    loadChallenges(db, me, gt(challenges.startsAt, new Date(Date.now() - 2 * DAY_MS))),
    db.select({ count: count() }).from(friendships).where(and(eq(friendships.addresseeId, me), eq(friendships.status, 'pending'))),
  ])
  // Read last, because waiting for a sleeping database can take 30 seconds.
  return { now: new Date().toISOString(), challenges: found, friendRequests: requests.count }
}

export async function getChallenge(db: Db, me: string, id: string, extraMs = 0): Promise<Challenge> {
  const [found] = await loadChallenges(db, me, eq(challenges.id, id), extraMs)
  if (!found) throw notFound('Challenge')
  return found
}

/** For taking a result. It doesn't expire until a round begun just before closing has had time to end. */
export const getChallengeToFinish = (db: Db, me: string, id: string) => getChallenge(db, me, id, HAND_IN_MS)

/**
 * For work done alone. Saved under the id of one of my challenges, it would stand where the challenge's own
 * result goes, and that one would then be refused.
 */
export async function checkNotChallenge(db: Db, me: string, id: string) {
  const [found] = await loadChallenges(db, me, eq(challenges.id, id))
  if (found) throw badRequest('This belongs to one of your challenges. Open it from the Friends page to hand it in.')
}

/** Someone who isn't my friend gets the same answer as an id that doesn't exist. */
export async function getProfile(db: Db, me: string, userId: string): Promise<FriendProfile> {
  const isSolved = and(
    eq(progressItems.userId, users.id),
    eq(progressItems.kind, 'problem'),
    inArray(progressItems.itemId, PROBLEM_IDS),
  )
  const [them] = await db
    .select({ ...person, solved: db.$count(progressItems, isSolved) })
    .from(users)
    .leftJoin(friendships, otherStudent(me))
    .where(and(eq(users.id, userId), or(eq(users.id, me), eq(friendships.status, 'accepted'))))
  if (!them) throw notFound('Friend')

  const [days, finished] = await Promise.all([
    db
      .select({ day: activityDays.day, count: activityDays.count })
      .from(activityDays)
      .where(and(eq(activityDays.userId, them.id), gt(activityDays.count, 0)))
      .orderBy(activityDays.day),
    them.id === me
      ? []
      : loadChallenges(db, me, and(eq(users.id, them.id), isNotNull(myResult.score), isNotNull(theirResult.score))),
  ])
  const today = indiaDay()
  const since = (day: string) => days.filter((d) => d.day >= day)
  const active = days.map((d) => d.day)
  return {
    ...them,
    streak: currentStreak(active, today),
    bestStreak: bestStreak(active),
    weekCount: since(shiftDay(today, -6)).reduce((sum, d) => sum + Math.min(d.count, MAX_A_DAY), 0),
    activity: Object.fromEntries(since(shiftDay(today, 1 - FRIEND_WEEKS * 7)).map((d) => [d.day, d.count])),
    challenges: finished,
  }
}

/**
 * Sending the same challenge again finds the first one while it waits for an answer. For two minutes it also
 * does if the friend has accepted, because the reply to the first may have been lost.
 */
export async function createChallenge(
  db: Db,
  me: string,
  { opponentId, examId, startsInMins }: ChallengeInput,
): Promise<Challenge> {
  if (startsInMins === undefined) throw badRequest('This page is out of date. Reload it, then send the challenge again.')
  const id = await db.transaction(async (tx) => {
    // Makes copies sent at the same moment take turns, so the second one finds the first.
    await tx.select({ id: users.id }).from(users).where(eq(users.id, me)).for('no key update')
    const now = Date.now()
    const [friend] = await tx
      .select({ name: users.name, sentId: challenges.id })
      .from(friendships)
      .innerJoin(users, eq(users.id, opponentId))
      .leftJoin(
        challenges,
        and(
          eq(challenges.challengerId, me),
          eq(challenges.opponentId, opponentId),
          eq(challenges.examId, examId),
          eq(challenges.startsInMins, startsInMins),
          or(
            and(eq(challenges.status, 'pending'), gt(challenges.startsAt, new Date(now - DAY_MS))),
            and(eq(challenges.status, 'accepted'), gt(challenges.createdAt, new Date(now - RETRY_MS))),
          ),
        ),
      )
      .where(and(between(me, opponentId), eq(friendships.status, 'accepted')))
      .limit(1)
      // Unfriending waits for this, and then withdraws the new challenge too.
      .for('key share', { of: friendships })
    if (!friend) throw notFound('Friend')
    if (friend.sentId) return friend.sentId

    const [sent] = await tx
      .insert(challenges)
      .values({ challengerId: me, opponentId, examId, startsInMins, startsAt: new Date(now) })
      .returning({ id: challenges.id })
    await limitRows(tx, me, {
      table: challenges,
      mine: and(
        eq(challenges.challengerId, me),
        eq(challenges.opponentId, opponentId),
        // Each one pops up on the friend's screen, so declining doesn't make room for another at once.
        or(ne(challenges.status, 'declined'), gt(challenges.createdAt, new Date(now - HOUR_MS))),
        gt(challenges.startsAt, new Date(now - DAY_MS)),
        lt(tx.$count(challengeResults, eq(challengeResults.challengeId, challenges.id)), 2),
      ),
      max: MAX_OPEN,
      message: `${MAX_OPEN} challenges you sent ${friend.name} are still open or were declined in the last hour. Wait until you’ve both finished one or one closes, or an hour after a decline.`,
    })
    return sent.id
  })
  return getChallenge(db, me, id)
}

/** One statement checks that it is still unanswered and open, so only the first answer counts and sets the start. */
export async function answerChallenge(
  db: Db,
  me: string,
  id: string,
  answer: 'accepted' | 'declined',
): Promise<Challenge> {
  const sent = await getChallenge(db, me, id)
  if (sent.sentByMe) throw forbidden('Only the person you challenged can answer it.')
  const now = Date.now()
  const startsAt =
    answer === 'accepted' && sent.startsInMins !== null ? new Date(now + sent.startsInMins * 60_000) : undefined
  await db
    .update(challenges)
    .set({ status: answer, startsAt })
    .where(
      and(
        eq(challenges.id, id),
        eq(challenges.opponentId, me),
        eq(challenges.status, 'pending'),
        gt(challenges.startsAt, new Date(now - DAY_MS)),
      ),
    )
  const found = await getChallenge(db, me, id)
  if (found.status === answer) return found
  if (found.status === 'expired') throw conflict('This challenge has expired.')
  throw conflict(`You’ve already ${found.status === 'declined' ? 'declined' : 'accepted'} this challenge.`)
}

const NOT_OPEN: Partial<Record<Challenge['status'], string>> = {
  pending: 'This challenge hasn’t been accepted yet.',
  declined: 'This challenge was declined.',
  expired: 'This challenge closed 24 hours after its start time, so the score can’t be counted.',
}

export function checkOpen(found: Challenge) {
  if (found.status === 'expired' && !found.startsAt) throw conflict('Nobody accepted this challenge within 24 hours.')
  const reason = NOT_OPEN[found.status]
  if (reason) throw conflict(reason)
  if (!found.startsAt || Date.parse(found.startsAt) > Date.now()) throw conflict('This challenge hasn’t started yet.')
}

/** A coding round from a page that is a release behind: the score, without the code. */
export async function submitScoreOnly(db: Db, me: string, id: string, result: ChallengeResult) {
  const found = await getChallengeToFinish(db, me, id)
  if (PAPERS.some((p) => p.id === found.examId)) {
    throw badRequest('The server marks this paper. Take it on the Mock exams page.')
  }
  return submitResult(db, me, found, result)
}

/** Sending the same result again is a retry and succeeds. A different one is refused. */
export async function submitResult(
  db: Db,
  me: string,
  challenge: Challenge,
  { score, total, durationSecs }: ChallengeResult,
): Promise<Challenge> {
  const { id } = challenge
  let found = challenge
  if (!found.mine) {
    checkOpen(found)
    await db
      .insert(challengeResults)
      .values({ challengeId: id, userId: me, score, total, durationSecs })
      .onConflictDoNothing()
    found = await getChallenge(db, me, id)
  }
  const { mine } = found
  if (mine?.score !== score || mine.total !== total || mine.durationSecs !== durationSecs) {
    throw conflict('You’ve already submitted a score for this challenge, and it can’t be changed.')
  }
  return found
}
