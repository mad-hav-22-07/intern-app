import type { CompetitionInput } from '@shared/contracts/competitions'
import { competition } from '@shared/contracts/competitions'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { createTestApp } from '../../../test/helpers'
import listings from '../../../data/competitions.json'
import { competitions, users } from '../../db/schema'
import { seedCompetitions } from './seed'

type TestApp = Awaited<ReturnType<typeof createTestApp>>
type Send = ReturnType<TestApp['as']>

let t: TestApp
let admin: Send
let student: Send

const fromNow = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString()

const input = (over: Partial<CompetitionInput> = {}): CompetitionInput => ({
  title: 'Winter case challenge',
  org: 'Consulting club',
  source: 'Unstop',
  roles: ['consult'],
  startsAt: fromNow(60 * 24),
  durationMins: null,
  timeLabel: 'Registration closes',
  prize: null,
  team: '2–4',
  tag: 'Case Comp',
  url: 'https://example.com/case',
  ...over,
})

beforeEach(async () => {
  t = await createTestApp()
  student = t.as('me23b000')
  admin = t.as('cs22b001')
  await admin('GET', '/api/competitions')
  await t.db.update(users).set({ isAdmin: true }).where(eq(users.rollNo, 'CS22B001'))
})
afterEach(() => t.close())

test('starts empty', async () => {
  expect(await student('GET', '/api/competitions')).toEqual({ status: 200, body: [] })
})

test('an admin adds, edits and removes a listing that students see', async () => {
  const added = await admin('POST', '/api/competitions', input())
  expect(added.status).toBe(200)
  const url = `/api/competitions/${added.body.id}`
  expect((await student('GET', '/api/competitions')).body).toEqual([added.body])

  const edited = await admin('PATCH', url, { prize: '₹50,000' })
  expect(edited.body).toEqual({ ...added.body, prize: '₹50,000' })

  expect((await admin('DELETE', url)).status).toBe(204)
  expect((await student('GET', '/api/competitions')).body).toEqual([])
  expect((await admin('DELETE', url)).status).toBe(404)
  expect((await admin('PATCH', url, { prize: null })).status).toBe(404)
})

test('a student cannot add, edit or remove', async () => {
  const { body } = await admin('POST', '/api/competitions', input())
  const url = `/api/competitions/${body.id}`
  expect((await student('POST', '/api/competitions', input())).status).toBe(403)
  expect((await student('PATCH', url, { title: 'Changed' })).status).toBe(403)
  expect((await student('DELETE', url)).status).toBe(403)
  expect((await student('GET', '/api/competitions')).body).toEqual([body])
})

test('lists what is still open, soonest first', async () => {
  const add = (over: Partial<CompetitionInput>) => admin('POST', '/api/competitions', input(over))
  await add({ title: 'Next week', startsAt: fromNow(60 * 24 * 7) })
  await add({ title: 'Running now', startsAt: fromNow(-30), durationMins: 120 })
  const { body } = await add({ title: 'Closed since' })
  await t.db
    .update(competitions)
    .set({ startsAt: new Date(fromNow(-1)) })
    .where(eq(competitions.id, body.id))

  const titles = (await student('GET', '/api/competitions')).body.map((c: { title: string }) => c.title)
  expect(titles).toEqual(['Running now', 'Next week'])
})

test.each([
  ['a link that is not https', { url: 'javascript:alert(1)' }],
  ['no roles', { roles: [] }],
  ['an unknown role', { roles: ['pilot'] }],
  ['a date without a time zone', { startsAt: '2030-01-01T10:00:00' }],
  ['a date that has passed', { startsAt: '2020-01-01T10:00:00+05:30' }],
])('refuses %s', async (_what, bad) => {
  expect((await admin('POST', '/api/competitions', { ...input(), ...bad })).status).toBe(400)
  const { body } = await admin('POST', '/api/competitions', input())
  expect((await admin('PATCH', `/api/competitions/${body.id}`, bad)).status).toBe(400)
  expect((await student('GET', '/api/competitions')).body).toEqual([body])
})

test('every listing in the file is complete and appears once', () => {
  for (const item of listings) expect(competition.safeParse(item).error, item.id).toBeUndefined()
  expect(new Set(listings.map((c) => c.id)).size).toBe(listings.length)
  expect(new Set(listings.map((c) => c.url)).size).toBe(listings.length)
})

test('loading the file twice changes nothing', async () => {
  await seedCompetitions(t.db)
  const first = await t.db.select().from(competitions).orderBy(competitions.id)
  await seedCompetitions(t.db)
  expect(await t.db.select().from(competitions).orderBy(competitions.id)).toEqual(first)
  expect(first).toHaveLength(listings.length)
})

test('loading the file keeps an admin’s edits and removals', async () => {
  await seedCompetitions(t.db)
  const [kept, removed] = listings.toSorted((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))
  await admin('PATCH', `/api/competitions/${kept.id}`, { title: 'Renamed by an admin' })
  await admin('DELETE', `/api/competitions/${removed.id}`)
  await seedCompetitions(t.db)

  const list: { id: string; title: string }[] = (await student('GET', '/api/competitions')).body
  expect(list.find((c) => c.id === kept.id)?.title).toBe('Renamed by an admin')
  expect(list.some((c) => c.id === removed.id)).toBe(false)
})

test('loading the file corrects a listing no admin has touched', async () => {
  await seedCompetitions(t.db)
  const { id, title } = listings[0]
  await t.db.update(competitions).set({ title: 'Old title' }).where(eq(competitions.id, id))
  await seedCompetitions(t.db)
  const [row] = await t.db.select().from(competitions).where(eq(competitions.id, id))
  expect(row.title).toBe(title)
})

test('loading the file hides a listing that left it, unless an admin has a hand in it', async () => {
  const old = { ...input(), startsAt: new Date(fromNow(60 * 24)) }
  await t.db.insert(competitions).values([
    { ...old, id: 'left-the-file', title: 'Closed early' },
    { ...old, id: 'left-but-edited', title: 'Edited before it left' },
    { ...old, id: listings[0].id, tag: 'removed' },
  ])
  await admin('PATCH', '/api/competitions/left-but-edited', { prize: '₹5,000' })
  const { body: added } = await admin('POST', '/api/competitions', input({ title: 'Added on the site' }))
  await seedCompetitions(t.db)

  const rows = await t.db.select().from(competitions)
  const tagOf = (id: string) => rows.find((c) => c.id === id)?.tag
  expect(tagOf('left-the-file')).toBe('removed')
  expect(tagOf('left-but-edited')).toBe('Case Comp')
  expect(tagOf(added.id)).toBe('Case Comp')
  // One that the file dropped once and has again.
  expect(tagOf(listings[0].id)).toBe(listings[0].tag)
})

test('refuses to make a running contest a deadline that has passed', async () => {
  const { body } = await admin('POST', '/api/competitions', input({ startsAt: fromNow(-30), durationMins: 120 }))
  const url = `/api/competitions/${body.id}`
  expect((await admin('PATCH', url, { durationMins: null })).status).toBe(400)
  expect((await admin('PATCH', url, { startsAt: body.startsAt, durationMins: null })).status).toBe(400)
  expect((await admin('PATCH', url, { durationMins: 90 })).status).toBe(200)
})
