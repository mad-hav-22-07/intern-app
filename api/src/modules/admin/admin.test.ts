import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { CLAUDE_ROUTES, type PeopleStats, type ServerStats } from '@shared/contracts/admin'
import { shiftDay } from '@shared/streak'
import { createTestApp } from '../../../test/helpers'
import { indiaDay } from '../../day'
import * as tables from '../../db/schema'
import type { RequestSample } from '../../traffic'
import { inMemory } from './memory'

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
  for (let i = 0; i < 50; i++) await t.app.inject({ method: 'POST', url: '/api/wake' })
  const after = (await admin('GET', SERVER)).body as ServerStats
  expect(after).toMatchObject({ requests: body.requests, delay: body.delay, routes: body.routes })
})

test('every address that is said to wait for Claude exists', () => {
  for (const route of CLAUDE_ROUTES) {
    const [method, url] = route.split(' ')
    expect(t.app.hasRoute({ method: method as 'POST', url }), route).toBe(true)
  }
})

test('requests that woke the database or waited for Claude don’t make the server look slow', async () => {
  const numbers = inMemory()
  const add = (sample: Partial<RequestSample>) => numbers.record({ route: 'GET /api/me', status: 200, ms: 70, dbMs: 40, wakeMs: 0, ...sample })
  for (let i = 0; i < 30; i++) add({ ms: 70 + i })
  add({ ms: 15_200, dbMs: 14_100, wakeMs: 14_000 })
  add({ route: 'GET /api/friends', ms: 19_000, dbMs: 18_900, wakeMs: 18_000, status: 500 })
  add({ route: 'POST /api/assistant', ms: 9000 })
  const stats = await numbers.read('hour')
  expect(stats).toMatchObject({
    requests: 33,
    errors: 1,
    delay: { requests: 30, median: 84, slowest: 98, longest: 99 },
    database: { requests: 30, longest: 40 },
    waking: { askedAgain: 0, waited: { requests: 2, longest: 19_000 }, gaveUp: 0, stillAsleep: false },
  })
  expect(stats.routes).toEqual([
    { route: 'POST /api/assistant', requests: 1, errors: 0, delay: { requests: 1, median: 9000, slowest: 9000, longest: 9000 } },
    { route: 'GET /api/me', requests: 31, errors: 0, delay: { requests: 30, median: 84, slowest: 98, longest: 99 } },
    { route: 'GET /api/friends', requests: 1, errors: 1, delay: null },
  ])

  add({ ms: 35_118, dbMs: 35_115, wakeMs: 35_113, wakeFailed: true, status: 500 })
  const asleep = await numbers.read('hour')
  expect(asleep).toMatchObject({ errors: 2, waking: { waited: { requests: 3 }, gaveUp: 1, stillAsleep: true } })
  expect(asleep.routes!.find((r) => r.route === 'GET /api/me')).toMatchObject({ errors: 0 })
  add({ ms: 9000, dbMs: 8900, wakeMs: 8000 })
  expect((await numbers.read('hour')).waking).toMatchObject({ gaveUp: 1, stillAsleep: false })
})

test('an answer that says only that the database is waking is no error, and doesn’t count as a delay', async () => {
  const numbers = inMemory()
  const add = (sample: Partial<RequestSample>) => numbers.record({ route: 'GET /api/me', status: 200, ms: 70, dbMs: 40, wakeMs: 0, ...sample })
  for (let i = 0; i < 6; i++) add({ status: 503, ms: 120, dbMs: 110, wakeMs: 110, waking: true })
  expect(await numbers.read('hour')).toMatchObject({
    requests: 6,
    errors: 0,
    delay: null,
    waking: { askedAgain: 6, waited: null, gaveUp: 0, stillAsleep: true },
    routes: [],
  })
  add({})
  expect(await numbers.read('hour')).toMatchObject({ errors: 0, delay: { requests: 1, longest: 70 }, waking: { askedAgain: 6, stillAsleep: false } })
  // Claude being out of reach is also a 503.
  add({ route: 'POST /api/feedback', status: 503 })
  expect((await numbers.read('hour')).errors).toBe(1)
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
