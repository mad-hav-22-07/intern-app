import { eq, inArray } from 'drizzle-orm'
import type { RoleId } from '@shared/contracts/common'
import type { FriendsOverview } from '@shared/contracts/friends'
import type { ForumPost } from '@shared/contracts/forum'
import type { Me } from '@shared/contracts/me'
import { shiftDay } from '@shared/streak'
import { buildApp } from '../../api/src/app'
import { verifyDevToken } from '../../api/src/auth'
import { indiaDay } from '../../api/src/day'
import type { Db } from '../../api/src/db/client'
import { activityDays, challengeResults, challenges, progressItems, users } from '../../api/src/db/schema'
import { DAY_MS } from '../../api/src/limits'

type Tester = {
  roll: string
  name: string
  branch: string
  cgpa: string
  targetRoles: RoleId[]
  isAdmin?: boolean
  /** How much they did, keyed by days before today. Nobody has done anything today. */
  past: Record<number, number>
  solved: string[]
}

export const TESTERS = {
  asha: {
    roll: 'zz24b101',
    name: 'Asha Tester',
    branch: 'Computer Science & Engineering',
    cgpa: '9.13',
    targetRoles: ['sde', 'quant'],
    past: { 20: 1, 19: 1, 18: 2, 17: 1, 16: 1, 15: 1, 4: 2, 3: 1, 2: 3, 1: 2 },
    solved: ['cp-distinct-window', 'cp-room-booking', 'cp-tp-mirror-message'],
  },
  bala: {
    roll: 'zz24b102',
    name: 'Bala Tester',
    branch: 'Mechanical Engineering',
    cgpa: '7.42',
    targetRoles: ['sde', 'consult'],
    past: { 2: 1, 1: 4 },
    solved: ['cp-distinct-window'],
  },
  chitra: {
    roll: 'zz24b103',
    name: 'Chitra Tester',
    branch: 'Chemical Engineering',
    cgpa: '8.57',
    targetRoles: ['consult'],
    past: { 4: 5, 3: 5, 2: 5 },
    solved: [],
  },
  divya: {
    roll: 'zz24b104',
    name: 'Divya Tester',
    branch: 'Civil Engineering',
    cgpa: '8.21',
    targetRoles: ['sde'],
    isAdmin: true,
    past: {},
    solved: [],
  },
} satisfies Record<string, Tester>

export type TesterName = keyof typeof TESTERS

/** What the browser keeps once they have seen the tour, which would otherwise open over Home. */
export const tourSeen = (who: TesterName) => ({ name: `ipd.tour.v1:${TESTERS[who].roll.toUpperCase()}`, value: 'seen' })

const ALL = Object.entries(TESTERS) as [TesterName, Tester][]

/**
 * Adds the testers, or puts them back to how they started. Asha and Bala are friends and have played one
 * challenge, Chitra is waiting for Asha to accept her, and one reported post is waiting for Divya.
 */
export async function addTesters(db: Db) {
  // Everything they made goes with them.
  await db.delete(users).where(inArray(users.rollNo, ALL.map(([, t]) => t.roll.toUpperCase())))

  const app = await buildApp({ db, verify: verifyDevToken })
  const ask = async <T>(who: TesterName, method: 'GET' | 'POST' | 'PATCH', path: string, payload?: object) => {
    const headers = { authorization: `Bearer dev.${TESTERS[who].roll}` }
    const reply = await app.inject({ method, url: `/api${path}`, payload, headers })
    if (reply.statusCode >= 400) throw new Error(`Couldn’t add ${who}: ${method} ${path} answered ${reply.body}`)
    return (reply.body ? reply.json() : undefined) as T
  }

  const ids = {} as Record<TesterName, string>
  const today = indiaDay()
  for (const [who, { name, branch, cgpa, targetRoles, isAdmin = false, past, solved }] of ALL) {
    const { profile } = await ask<Me>(who, 'GET', '/me')
    ids[who] = profile.id
    await ask(who, 'PATCH', '/me/profile', { name, branch, year: '3rd year', cgpa, targetRoles })
    const joined = new Date(Date.now() - 21 * DAY_MS)
    await db.update(users).set({ isAdmin, createdAt: joined }).where(eq(users.id, profile.id))
    const days = Object.entries(past).map(([ago, count]) => ({ userId: profile.id, day: shiftDay(today, -ago), count }))
    if (days.length) await db.insert(activityDays).values(days)
    const items = solved.map((itemId) => ({ userId: profile.id, kind: 'problem', itemId, createdAt: joined }))
    if (items.length) await db.insert(progressItems).values(items)
  }

  await ask('asha', 'POST', '/friends/requests', { userId: ids.bala })
  const { incoming } = await ask<FriendsOverview>('bala', 'GET', '/friends')
  await ask('bala', 'POST', `/friends/requests/${incoming[0].id}/accept`)
  await ask('chitra', 'POST', '/friends/requests', { userId: ids.asha })

  // Straight into the database, because one sent through the API can’t have started two days ago.
  const startsAt = new Date(Date.now() - 2 * DAY_MS)
  const [{ challengeId }] = await db
    .insert(challenges)
    .values({ challengerId: ids.asha, opponentId: ids.bala, examId: 'e4', startsAt, createdAt: startsAt, status: 'accepted' })
    .returning({ challengeId: challenges.id })
  await db.insert(challengeResults).values([
    { challengeId, userId: ids.asha, score: 7, total: 8, durationSecs: 540 },
    { challengeId, userId: ids.bala, score: 5, total: 8, durationSecs: 615 },
  ])

  const question = await ask<ForumPost>('bala', 'POST', '/forum/posts', {
    title: 'Which guesstimates should I start with?',
    body: 'I have done the ones in Practice. What did you do next?',
    topic: 'consult',
    flair: 'Question',
    isAnonymous: false,
  })
  await ask('asha', 'POST', `/forum/posts/${question.id}/comments`, {
    parentId: null,
    body: 'The Guesstimates paper in Mock exams. It draws new questions each time.',
    isAnonymous: false,
  })
  const anonymous = await ask<ForumPost>('chitra', 'POST', '/forum/posts', {
    title: 'I went blank in my first mock interview',
    body: 'Has this happened to anyone else? What helped?',
    topic: 'general',
    flair: 'Discussion',
    isAnonymous: true,
  })
  await ask('bala', 'POST', '/forum/reports', { target: { kind: 'post', id: anonymous.id }, reason: 'Something else' })
  await app.close()
}
