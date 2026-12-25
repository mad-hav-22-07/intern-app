import { eq } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import type { Me } from '@shared/contracts/me'
import { createTestApp } from '../../../test/helpers'
import { users } from '../../db/schema'

let t: Awaited<ReturnType<typeof createTestApp>>
beforeAll(async () => {
  t = await createTestApp()
})
afterAll(() => t.close())

// 23:50 on 24 December in India, which is still the afternoon of the 24th in UTC.
const LATE_EVENING = new Date('2026-12-24T18:20:00Z')
const TODAY = '2026-12-24'
const TOMORROW = '2026-12-25'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: LATE_EVENING })
})
afterEach(() => vi.useRealTimers())

let next = 100
/** A student nobody else in this file uses. */
const newStudent = () => t.as(`me23b${next++}`)

const tick = (ids: string[], extra: object = {}) => ({ kind: 'resource', ids, done: true, log: true, ...extra })
const getMe = async (as: ReturnType<typeof t.as>) => (await as('GET', '/api/me')).body as Me

test('a new student starts with nothing', async () => {
  const { status, body } = await t.as('me23b000')('GET', '/api/me')
  expect(status).toBe(200)
  expect(body).toEqual({
    profile: {
      id: expect.any(String),
      email: 'me23b000@smail.iitm.ac.in',
      rollNo: 'ME23B000',
      name: 'ME23B000',
      branch: '',
      year: '',
      cgpa: '',
      targetRoles: [],
      isAdmin: false,
    },
    items: { resource: [], competition: [], daily: [], problem: [] },
    activity: {},
    dailyGoal: 3,
    today: TODAY,
  })
})

test('a second student can’t see or change the first one’s data', async () => {
  const [first, second] = [newStudent(), newStudent()]
  await first('PUT', '/api/me/items', tick(['r-os', 'r-dbms']))
  await first('PATCH', '/api/me/profile', { name: 'First Student', cgpa: '9.1' })
  await first('PATCH', '/api/me/settings', { dailyGoal: 5 })
  const before = await getMe(first)

  await second('PUT', '/api/me/items', tick(['r-os'], { done: false }))
  await second('PATCH', '/api/me/profile', { id: before.profile.id, name: 'Someone Else' })
  await second('PATCH', '/api/me/settings', { dailyGoal: 1, userId: before.profile.id })
  await second('POST', '/api/me/activity', { kind: 'manual', userId: before.profile.id })
  await second('POST', '/api/me/import', { items: { resource: ['r-net'] }, userId: before.profile.id })

  expect(await getMe(first)).toEqual(before)
  const other = await getMe(second)
  expect(other.profile.name).toBe('Someone Else')
  expect(other.items.resource).toEqual(['r-net'])
  expect(JSON.stringify(other)).not.toContain('First Student')
})

test("no route changes the admin flag, email or roll number", async () => {
  const as = newStudent()
  const { profile } = await getMe(as)
  const forged = {
    isAdmin: true,
    is_admin: true,
    email: 'dean@smail.iitm.ac.in',
    rollNo: 'AA00A000',
    id: '00000000-0000-4000-8000-000000000000',
  }
  await as('PATCH', '/api/me/profile', { ...forged, branch: 'Physics' })
  await as('PATCH', '/api/me/settings', { ...forged, dailyGoal: 4 })
  await as('PUT', '/api/me/items', tick(['r-os'], forged))
  await as('POST', '/api/me/activity', { kind: 'manual', ...forged })
  await as('POST', '/api/me/import', { items: {}, ...forged })

  expect((await getMe(as)).profile).toEqual({ ...profile, branch: 'Physics' })
  const [row] = await t.db.select().from(users).where(eq(users.id, profile.id))
  expect(row).toMatchObject({ isAdmin: false, email: profile.email, rollNo: profile.rollNo })
})

test('ticking twice counts once', async () => {
  const as = newStudent()
  expect((await as('PUT', '/api/me/items', tick(['r-os']))).body).toEqual({ today: TODAY, count: 1 })
  expect((await as('PUT', '/api/me/items', tick(['r-os']))).body).toEqual({ today: TODAY, count: 1 })
  expect((await as('PUT', '/api/me/items', tick(['r-os', 'r-net', 'r-net']))).body.count).toBe(2)
  expect((await getMe(as)).items.resource.sort()).toEqual(['r-net', 'r-os'])
})

test('two tabs ticking the same item at once count it once', async () => {
  const as = newStudent()
  await getMe(as)
  await Promise.all(Array.from({ length: 5 }, () => as('PUT', '/api/me/items', tick(['r-os']))))
  expect((await getMe(as)).activity).toEqual({ [TODAY]: 1 })
})

test('unticking takes back what the tick added, and no more', async () => {
  const as = newStudent()
  await as('PUT', '/api/me/items', tick(['r-os', 'r-net']))
  const untick = tick(['r-os'], { done: false })
  expect((await as('PUT', '/api/me/items', untick)).body.count).toBe(1)
  expect((await as('PUT', '/api/me/items', untick)).body.count).toBe(1)
  expect((await as('PUT', '/api/me/items', tick(['never-ticked'], { done: false }))).body.count).toBe(1)
})

test('unticking yesterday’s work leaves both days alone', async () => {
  const as = newStudent()
  await as('PUT', '/api/me/items', tick(['r-os']))
  vi.setSystemTime(new Date('2026-12-24T18:40:00Z'))
  await as('PUT', '/api/me/items', tick(['r-net']))
  const { body } = await as('PUT', '/api/me/items', tick(['r-os'], { done: false }))
  expect(body).toEqual({ today: TOMORROW, count: 1 })
  expect((await getMe(as)).activity).toEqual({ [TODAY]: 1, [TOMORROW]: 1 })
})

test('the day changes at midnight in India', async () => {
  const as = newStudent()
  vi.setSystemTime(new Date('2026-12-24T18:29:59Z'))
  expect((await as('PUT', '/api/me/items', tick(['a']))).body.today).toBe(TODAY)
  vi.setSystemTime(new Date('2026-12-24T18:30:00Z'))
  expect((await as('PUT', '/api/me/items', tick(['b']))).body).toEqual({ today: TOMORROW, count: 1 })
  expect(await getMe(as)).toMatchObject({ today: TOMORROW, activity: { [TODAY]: 1, [TOMORROW]: 1 } })
})

test('marking a whole chapter records it without counting toward today', async () => {
  const as = newStudent()
  await as('PUT', '/api/me/items', tick(['r-os']))
  const chapter = Array.from({ length: 1200 }, (_, i) => `ch-${i}`)
  expect((await as('PUT', '/api/me/items', tick(chapter, { log: false }))).body.count).toBe(1)
  expect((await getMe(as)).items.resource).toHaveLength(1201)

  // One of them unticked by hand never counted, so there is nothing to take back.
  expect((await as('PUT', '/api/me/items', tick(['ch-0'], { done: false }))).body.count).toBe(1)
  expect((await as('PUT', '/api/me/items', tick(chapter, { done: false, log: false }))).body.count).toBe(1)
  expect((await getMe(as)).items.resource).toEqual(['r-os'])
})

test('a contest on the calendar is kept without counting toward today', async () => {
  const as = newStudent()
  await as('PUT', '/api/me/items', tick(['r-os']))
  const contest = (done: boolean) => as('PUT', '/api/me/items', tick(['cf-2050'], { kind: 'competition', done }))
  expect((await contest(true)).body.count).toBe(1)
  expect((await getMe(as)).items.competition).toEqual(['cf-2050'])
  expect((await contest(false)).body.count).toBe(1)
})

test('one account can hold 6000 items, far more than the site has', async () => {
  const as = newStudent()
  const batch = (n: number) => tick(Array.from({ length: 1200 }, (_, i) => `${n}-${i}`), { log: false })
  for (let n = 0; n < 5; n++) expect((await as('PUT', '/api/me/items', batch(n))).status).toBe(200)
  expect((await as('PUT', '/api/me/items', tick(['one-more']))).status).toBe(429)
  expect((await as('POST', '/api/me/import', { items: { problem: ['one-more'] } })).status).toBe(429)
  expect((await getMe(as)).items).toMatchObject({ problem: [] })

  await as('PUT', '/api/me/items', tick(['0-0'], { done: false }))
  expect((await as('PUT', '/api/me/items', tick(['one-more']))).status).toBe(200)
})

test('clearing in bulk can’t be used to count the same tick again', async () => {
  const as = newStudent()
  for (let i = 0; i < 3; i++) {
    await as('PUT', '/api/me/items', tick(['r-os']))
    await as('PUT', '/api/me/items', tick(['r-os'], { done: false, log: false }))
  }
  expect((await as('PUT', '/api/me/items', tick(['r-os']))).body.count).toBe(1)
})

test('the same id under two kinds is two separate items', async () => {
  const as = newStudent()
  await as('PUT', '/api/me/items', tick(['x']))
  await as('PUT', '/api/me/items', tick(['x'], { kind: 'problem' }))
  await as('PUT', '/api/me/items', tick(['x'], { done: false }))
  expect((await getMe(as)).items).toMatchObject({ resource: [], problem: ['x'] })
})

test('each kind of activity stops counting at its daily limit', async () => {
  const as = newStudent()
  const log = async (kind: string) => (await as('POST', '/api/me/activity', { kind })).body.count
  expect(await log('manual')).toBe(1)
  expect(await log('manual')).toBe(1)
  for (let i = 0; i < 6; i++) await log('forum')
  expect(await log('mock-exam')).toBe(5)

  const me = await getMe(as)
  expect(me.activity).toEqual({ [TODAY]: 5 })
  expect(Object.values(me.items).flat()).toEqual([])

  vi.setSystemTime(new Date('2026-12-24T18:30:00Z'))
  expect(await log('manual')).toBe(1)
})

test('ticks are not accepted as activity, since they already count', async () => {
  const res = await newStudent()('POST', '/api/me/activity', { kind: 'resource' })
  expect(res.status).toBe(400)
})

test('importing browser progress adds items without inventing a streak', async () => {
  const as = newStudent()
  await as('PUT', '/api/me/items', tick(['r-os']))
  const items = { resource: ['r-os', 'r-net'], problem: ['cp-pair-sum'], daily: ['sde:20445'] }
  const first = await as('POST', '/api/me/import', { items })
  expect(first.status).toBe(200)
  expect(first.body.activity).toEqual({ [TODAY]: 1 })
  expect(first.body.items.resource.sort()).toEqual(['r-net', 'r-os'])
  expect(first.body.items).toMatchObject({ problem: ['cp-pair-sum'], daily: ['sde:20445'], competition: [] })

  const again = await as('POST', '/api/me/import', { items })
  expect(again.body.items.resource).toHaveLength(2)
  expect((await as('POST', '/api/me/import', { items: {} })).status).toBe(200)
})

test('saves a trimmed profile and returns it', async () => {
  const as = newStudent()
  const { status, body } = await as('PATCH', '/api/me/profile', {
    name: '  Asha Rao ',
    cgpa: '8.74',
    targetRoles: ['sde', 'quant', 'sde'],
  })
  expect(status).toBe(200)
  expect(body).toMatchObject({ name: 'Asha Rao', cgpa: '8.74', targetRoles: ['sde', 'quant'], branch: '' })
  expect((await getMe(as)).profile).toEqual(body)
  expect((await as('PATCH', '/api/me/profile', {})).status).toBe(200)
})

test('a name can’t turn the text beside it backwards, and Indian scripts keep their joiners', async () => {
  const save = async (name: string) => (await newStudent()('PATCH', '/api/me/profile', { name })).body.name
  expect(await save('\u202eadmin')).toBe('admin')
  expect(await save('\u0d28\u0d3f\u0d7b\u200d \u0915\u094d\u200d\u0937')).toBe('\u0d28\u0d3f\u0d7b\u200d \u0915\u094d\u200d\u0937')
})

test.each([
  ['PATCH', 'profile', { name: 'A' }, 'name: Enter your full name.'],
  ['PATCH', 'profile', { name: 'Null\u0000byte' }, 'name: '],
  ['PATCH', 'profile', { name: '\u200b\u200b' }, 'name: Enter your full name.'],
  ['PATCH', 'profile', { cgpa: '11' }, 'cgpa: Enter a CGPA from 0 to 10, like 8.74.'],
  ['PATCH', 'profile', { cgpa: 'high' }, 'cgpa: Enter a CGPA from 0 to 10, like 8.74.'],
  ['PATCH', 'profile', { targetRoles: ['astronaut'] }, 'targetRoles'],
  ['PATCH', 'settings', { dailyGoal: 0 }, 'dailyGoal'],
  ['PATCH', 'settings', { dailyGoal: 2.5 }, 'dailyGoal'],
  ['PUT', 'items', tick([]), 'ids'],
  ['PUT', 'items', tick(['bad\u0000id']), 'ids'],
  ['PUT', 'items', tick(['\ud800'], { done: false }), 'ids'],
  ['PUT', 'items', tick(['ok'], { kind: 'activity' }), 'kind'],
  ['POST', 'activity', { kind: 'nap' }, 'kind'],
  ['POST', 'import', { items: { activity: ['x'] } }, 'items'],
] as const)('%s /me/%s rejects %j', async (method, path, body, message) => {
  const res = await t.as('me23b000')(method, `/api/me/${path}`, body)
  expect(res.status).toBe(400)
  expect(res.body.error.message).toContain(message)
})
