import { asc, getTableName, sql } from 'drizzle-orm'
import type { PgTable } from 'drizzle-orm/pg-core'
import type { FriendsOverview } from '@shared/contracts/friends'
import type { ForumPost } from '@shared/contracts/forum'
import type { StartedExam } from '@shared/contracts/exams'
import type { Me } from '@shared/contracts/me'
import { buildApp } from '../../api/src/app'
import { verifyDevToken } from '../../api/src/auth'
import type { Db } from '../../api/src/db/client'
import * as schema from '../../api/src/db/schema'

/** Asks the API as one student, on a local database. */
export async function students(db: Db) {
  const app = await buildApp({ db, verify: verifyDevToken })
  const as =
    (roll: string) =>
    async <T>(method: 'GET' | 'POST' | 'PUT', path: string, payload?: object) => {
      const reply = await app.inject({ method, url: `/api${path}`, payload, headers: { authorization: `Bearer dev.${roll}` } })
      if (reply.statusCode >= 400) throw new Error(`${roll}: ${method} ${path} answered ${reply.body}`)
      return (reply.body ? reply.json() : undefined) as T
    }
  return { as, close: () => app.close() }
}

type Ask = Awaited<ReturnType<typeof students>>['as'] extends (roll: string) => infer R ? R : never

export const idOf = async (who: Ask) => (await who<Me>('GET', '/me')).profile.id

export const post = (who: Ask, title: string, isAnonymous = false) =>
  who<ForumPost>('POST', '/forum/posts', { title, body: 'What did you do?', topic: 'general', flair: 'Question', isAnonymous })

export async function befriend(who: Ask, other: Ask) {
  await who('POST', '/friends/requests', { userId: await idOf(other) })
  const { incoming } = await other<FriendsOverview>('GET', '/friends')
  await other('POST', `/friends/requests/${incoming[0].id}/accept`)
}

export async function finishPaper(who: Ask) {
  const { seed, version, questions } = await who<StartedExam>('POST', '/exams/e4/start', {})
  await who('POST', '/exams/e4/submit', { seed, version, answers: questions.map(() => 0), durationSecs: 60 })
}

/** Three students who aren't testers, with something in every table a tester also writes to. */
export async function addOthers(db: Db) {
  const { as, close } = await students(db)
  // The last has a roll number beside the testers' own.
  const [first, second, third] = [as('zz24b001'), as('zz24b002'), as('zz24b110')]
  for (const who of [first, second, third]) {
    await who('PUT', '/me/items', { kind: 'problem', ids: ['cp-pair-sum'], done: true, log: true })
  }
  await befriend(first, second)
  await third('POST', '/friends/requests', { userId: await idOf(first) })
  const question = await post(first, 'How long should a resume be, in pages?')
  const answer = await second<{ id: string }>('POST', `/forum/posts/${question.id}/comments`, { parentId: null, body: 'One.', isAnonymous: false })
  await third('POST', `/forum/posts/${question.id}/comments`, { parentId: answer.id, body: 'Agreed.', isAnonymous: true })
  await second('PUT', '/forum/votes', { target: { kind: 'post', id: question.id }, value: 1 })
  await third('POST', '/forum/reports', { target: { kind: 'post', id: question.id }, reason: 'Something else' })
  await first('GET', '/friends/people?q=zz24')
  await finishPaper(first)
  const [a, b] = [await idOf(first), await idOf(second)]
  const [{ challengeId }] = await db
    .insert(schema.challenges)
    .values({ challengerId: a, opponentId: b, examId: 'e4', startsAt: new Date(), status: 'accepted' })
    .returning({ challengeId: schema.challenges.id })
  await db.insert(schema.challengeResults).values({ challengeId, userId: a, score: 3, total: 8, durationSecs: 60 })
  await db.insert(schema.aiUsage).values({ userId: a, day: '2026-12-24', count: 2 })
  await close()
}

const TABLES = [
  schema.users,
  schema.progressItems,
  schema.activityDays,
  schema.forumPosts,
  schema.forumComments,
  schema.forumVotes,
  schema.forumReports,
  schema.friendships,
  schema.challenges,
  schema.challengeResults,
  schema.attempts,
  schema.competitions,
  schema.bluebookEntries,
  schema.aiUsage,
  schema.interviews,
  schema.peopleSearches,
] satisfies PgTable[]

/** Every row in the database, to compare before and after. */
export async function everyRow(db: Db): Promise<Record<string, string[]>> {
  const all: Record<string, string[]> = {}
  for (const table of TABLES) {
    const row = sql<string>`${sql.identifier(getTableName(table))}::text`
    all[getTableName(table)] = (await db.select({ row }).from(table).orderBy(asc(row))).map((r) => r.row)
  }
  return all
}
