import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import type { PeopleStats, ServerStats } from '@shared/contracts/admin'
import { shiftDay } from '@shared/streak'
import { createTestApp } from '../../../test/helpers'
import { indiaDay } from '../../day'
import * as tables from '../../db/schema'

let t: Awaited<ReturnType<typeof createTestApp>>
const PEOPLE = '/api/admin/people'
const SERVER = '/api/admin/server?range=hour'

const idOf = async (roll: string) => (await t.as(roll)('GET', '/api/me')).body.profile.id as string
const makeAdmin = async (roll: string) => {
  const id = await idOf(roll)
  await t.db.update(tables.users).set({ isAdmin: true }).where(eq(tables.users.id, id))
  return id
}

beforeAll(async () => {
  t = await createTestApp()
})
afterAll(() => t.close())

test('only admins see either tab', async () => {
  for (const url of [PEOPLE, SERVER]) {
    expect((await t.as('zz24b201')('GET', url)).status).toBe(403)
    expect((await t.app.inject(url)).statusCode).toBe(401)
    const outsider = await t.app.inject({ url, headers: { authorization: 'Bearer forged' } })
    expect(outsider.statusCode).toBe(401)
  }
  await makeAdmin('zz24b299')
  expect((await t.as('zz24b299')('GET', PEOPLE)).status).toBe(200)
  expect((await t.as('zz24b299')('GET', SERVER)).status).toBe(200)
  expect((await t.as('zz24b299')('GET', '/api/admin/server?range=year')).status).toBe(400)
})

test('the people counts match what happened, and hold nobody’s details', async () => {
  const today = indiaDay()
  const at = (daysAgo: number) => new Date(`${shiftDay(today, -daysAgo)}T00:30:00+05:30`)
  const admin = await makeAdmin('zz24b299')
  const [a, b, c] = await Promise.all(['zz24b201', 'zz24b202', 'zz24b203'].map(idOf))
  const joined = (id: string, createdAt: Date) =>
    t.db.update(tables.users).set({ createdAt }).where(eq(tables.users.id, id))
  await joined(admin, at(200))
  await joined(a, at(6))
  await joined(b, at(7))
  await joined(c, at(0))

  await t.db.insert(tables.activityDays).values([
    { userId: a, day: today, count: 4 },
    { userId: a, day: shiftDay(today, -1), count: 1 },
    // Ticked something and cleared it again, so nothing counted.
    { userId: b, day: today, count: 0 },
    { userId: b, day: shiftDay(today, -6), count: 2 },
    { userId: c, day: shiftDay(today, -7), count: 2 },
    { userId: c, day: shiftDay(today, -40), count: 2 },
  ])
  const post = { title: 'Case prep partner', body: 'Anyone free?', topic: 'general', flair: 'Question' }
  const [first] = await t.db
    .insert(tables.forumPosts)
    .values([
      { ...post, authorId: a, isAnonymous: true },
      { ...post, authorId: b, createdAt: at(30) },
    ])
    .returning({ id: tables.forumPosts.id })
  await t.db.insert(tables.forumComments).values([
    { postId: first.id, authorId: b, body: 'Me', createdAt: at(3) },
    { postId: first.id, authorId: b, body: 'Gone', deleted: true },
  ])
  await t.db.insert(tables.friendships).values([
    { requesterId: a, addresseeId: b, status: 'accepted', acceptedAt: at(0) },
    { requesterId: a, addresseeId: c },
  ])
  await t.db
    .insert(tables.challenges)
    .values({ challengerId: a, opponentId: b, examId: 'x', startsAt: at(0), createdAt: at(8) })
  await t.db.insert(tables.aiUsage).values([
    { userId: a, day: today, count: 3 },
    { userId: b, day: today, count: 2 },
    { userId: b, day: shiftDay(today, -2), count: 5 },
  ])

  const { body } = (await t.as('zz24b299')('GET', PEOPLE)) as { body: PeopleStats }
  expect(body).toMatchObject({
    joined: { today: 1, week: 2, total: 4 },
    active: { today: 1, week: 2, total: 3 },
    posts: { today: 1, week: 1, total: 2 },
    comments: { today: 0, week: 1, total: 1 },
    friendships: { today: 1, week: 1, total: 1 },
    challenges: { today: 0, week: 0, total: 1 },
    aiQuestions: { today: 5, week: 10, total: 10 },
  })

  expect(body.days).toHaveLength(30)
  expect(body.days[29]).toEqual({ day: today, joined: 1, active: 1 })
  expect(body.days[23]).toEqual({ day: shiftDay(today, -6), joined: 1, active: 1 })
  expect(body.days[22]).toEqual({ day: shiftDay(today, -7), joined: 1, active: 1 })
  expect(body.days[0].day).toBe(shiftDay(today, -29))

  const sent = JSON.stringify(body).toLowerCase()
  for (const secret of ['zz24', 'smail', a, b, c, 'partner']) expect(sent).not.toContain(secret)
})

test('the server numbers come from memory here, and leave out looking at them', async () => {
  const admin = t.as('zz24b299')
  await t.as('zz24b201')('GET', '/api/forum/topics')
  await admin('GET', SERVER)
  const { body } = (await admin('GET', SERVER)) as { body: ServerStats }
  expect(body.source).toBe('memory')
  expect(body.live).toBeNull()
  expect(body.errors).toBe(0)
  expect(body.requests).toBeGreaterThan(1)
  expect(body.delay!.median).toBeLessThanOrEqual(body.delay!.slowest)
  expect(body.database).not.toBeNull()
  const routes = body.routes!.map((r) => r.route)
  expect(routes).toContain('GET /api/forum/topics')
  expect(routes).not.toContain('GET /api/admin/server')

  // Anyone can send these without signing in, so they must not move the numbers.
  for (let i = 0; i < 50; i++) await t.app.inject(i % 2 ? '/api/health' : `/api/nowhere/${i}`)
  const after = (await admin('GET', SERVER)).body as ServerStats
  expect(after).toMatchObject({ requests: body.requests, delay: body.delay, routes: body.routes })
})

test('an admin who was just checked can read the server numbers while the database is down', async () => {
  const down = await createTestApp()
  const id = (await down.as('zz24b299')('GET', '/api/me')).body.profile.id
  await down.db.update(tables.users).set({ isAdmin: true }).where(eq(tables.users.id, id))
  expect((await down.as('zz24b299')('GET', SERVER)).status).toBe(200)
  await down.db.update(tables.users).set({ isAdmin: false }).where(eq(tables.users.id, id))

  const asked = vi.spyOn(down.db, 'select')
  expect((await down.as('zz24b299')('GET', SERVER)).status).toBe(200)
  expect(asked).not.toHaveBeenCalled()

  // Nothing with students in it uses that memory, and it runs out.
  expect((await down.as('zz24b299')('GET', PEOPLE)).status).toBe(403)
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 11 * 60_000 })
  expect((await down.as('zz24b299')('GET', SERVER)).status).toBe(403)
  vi.useRealTimers()
  await down.close()
  // It sets up a database of its own, which gets the same time in `hookTimeout`.
}, 30_000)
