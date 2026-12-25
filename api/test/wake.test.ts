import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { buildApp } from '../src/app'
import { verifyDevToken } from '../src/auth'
import { auroraWaker, migrateAurora } from '../src/db/client'
import type { RequestSample } from '../src/traffic'
import { openTestAurora } from './aurora'

let aurora: Awaited<ReturnType<typeof openTestAurora>>
let samples: RequestSample[]
let log: string[]
beforeEach(async () => {
  aurora = await openTestAurora()
  samples = []
  log = []
})
afterEach(async () => {
  vi.useRealTimers()
  await aurora.close()
})

const server = { record: (sample: RequestSample) => void samples.push(sample), read: () => Promise.reject(new Error('not used here')) }
const open = (wake: () => Promise<void>) =>
  buildApp({ db: aurora.db, verify: verifyDevToken, server, wake }, { write: (line) => void log.push(line) })
const auroraNames = { database: 'd', resourceArn: 'r', secretArn: 's' }

const headers = { authorization: 'Bearer dev.zz24b101' }
const WAKING = { error: { code: 'database_waking', message: expect.stringContaining('Wait a minute') } }

test('a request that finds the database asleep hears so at once, is marked with it, and works once it is awake', async () => {
  await migrateAurora(aurora.db)
  const app = await open(async () => {})
  aurora.sleep(1)
  const from = Date.now()
  const told = await app.inject({ url: '/api/me', headers })
  // The code that waits for a wake asks again only after a second.
  expect(Date.now() - from).toBeLessThan(900)
  expect({ status: told.statusCode, body: told.json() }).toEqual({ status: 503, body: WAKING })
  expect((await app.inject({ url: '/api/me', headers })).statusCode).toBe(200)

  const [asleep, awake] = samples
  expect(asleep).toMatchObject({ status: 503, waking: true, wakeMs: expect.any(Number) })
  expect(asleep.wakeMs).toBeGreaterThan(0)
  expect(asleep).not.toHaveProperty('wakeFailed')
  expect(awake.wakeMs).toBe(0)
  expect(awake).not.toHaveProperty('waking')
  expect(JSON.parse(log[0])).toMatchObject({ level: 30, route: 'GET /api/me', waking: true })
})

test('every address that needs a login says so before it has asked the database anything else', async () => {
  await migrateAurora(aurora.db)
  const app = await open(async () => {})
  const routes: [method: 'GET', url: string][] = []
  const parents: string[] = []
  for (const line of app.printRoutes({ commonPrefix: false }).split('\n')) {
    const [, indent, part, methods] = /^([\s│]*)[├└]── (\S*)(?: \(([^)]+)\))?/.exec(line) ?? []
    if (part === undefined) continue
    parents.length = indent.length / 4
    parents.push(part)
    const url = parents.join('').replace(/:\w+/g, '0b44a36a-2c94-4b0c-8804-2e07b3084dda')
    for (const method of methods?.split(', ') ?? []) if (method !== 'HEAD') routes.push([method as 'GET', url])
  }
  const withoutLogin = ['GET /api/health', 'POST /api/wake']
  const signedIn = routes.filter(([method, url]) => !withoutLogin.includes(`${method} ${url}`))
  expect(signedIn).toHaveLength(routes.length - withoutLogin.length)
  expect(signedIn.length).toBeGreaterThan(50)

  for (const [method, url] of signedIn) {
    aurora.sleep(2)
    const { statusCode, body } = await app.inject({ method, url, headers, ...(method !== 'GET' && { payload: {} }) })
    // One of the two refusals is left, so this was its first and only question.
    expect([method, url, statusCode, JSON.parse(body), aurora.refusalsLeft()]).toEqual([method, url, 503, WAKING, 1])
  }
})

test('a change sent again until the database is awake is saved once', async () => {
  await migrateAurora(aurora.db)
  const app = await open(async () => {})
  aurora.sleep(3)
  const tick = () =>
    app.inject({ method: 'POST', url: '/api/me/activity', headers, payload: { kind: 'mock-exam' } })
  const statuses: number[] = []
  while (statuses.at(-1) !== 200) statuses.push((await tick()).statusCode)
  expect(statuses).toEqual([503, 503, 503, 200])
  const { activity, today } = (await app.inject({ url: '/api/me', headers })).json()
  expect(activity).toEqual({ [today]: 1 })
})

test('a request that has reached the database waits for it, because it may have saved something', async () => {
  await migrateAurora(aurora.db)
  const app = await open(async () => {})
  await app.inject({ url: '/api/me', headers })
  aurora.sleep(1, 1)
  const saved = await app.inject({ method: 'POST', url: '/api/me/activity', headers, payload: { kind: 'mock-exam' } })
  expect(saved.statusCode).toBe(200)
  expect(samples[1].wakeMs).toBeGreaterThanOrEqual(1000)
  expect(samples[1].wakeMs).toBeLessThanOrEqual(samples[1].dbMs!)
  expect(samples[1]).not.toHaveProperty('waking')
  expect(samples[1]).not.toHaveProperty('wakeFailed')
})

test('one that waited in vain fails for good, so that nothing sends it again', async () => {
  await migrateAurora(aurora.db)
  const app = await open(async () => {})
  aurora.sleep(100, 1)
  vi.useFakeTimers({ toFake: ['Date'] })
  const asking = app.inject({ url: '/api/me', headers })
  await vi.waitFor(() => expect(aurora.refusalsLeft()).toBeLessThan(100))
  vi.setSystemTime(Date.now() + 36_000)
  const { statusCode, body } = await asking
  expect({ statusCode, code: JSON.parse(body).error.code }).toEqual({ statusCode: 500, code: 'server_error' })
  expect(samples[0]).toMatchObject({ status: 500, wakeFailed: true })
  expect(samples[0].wakeMs).toBeGreaterThan(35_000)
  expect(samples[0]).not.toHaveProperty('waking')
})

test('waking asks a sleeping database once, doesn’t wait for it, and tells nobody how it went', async () => {
  const app = await open(await auroraWaker(auroraNames))
  const wake = async () => {
    const { statusCode, body } = await app.inject({ method: 'POST', url: '/api/wake' })
    return { statusCode, body }
  }
  const said = { statusCode: 204, body: '' }

  aurora.sleep(100)
  const from = Date.now()
  expect(await wake()).toEqual(said)
  // The code that waits for a wake asks again only after a second.
  expect(Date.now() - from).toBeLessThan(1000)
  expect(log.filter((line) => JSON.parse(line).level > 30)).toEqual([])
  aurora.sleep(0)

  const down = await open(() => Promise.reject(new Error('no permission')))
  const refused = await down.inject({ method: 'POST', url: '/api/wake' })
  expect({ statusCode: refused.statusCode, body: refused.body }).toEqual(said)
  expect(log.filter((line) => JSON.parse(line).level > 30)).toHaveLength(1)
})

test('however many people ask, the database hears of it once a minute', async () => {
  const wake = vi.fn(async () => {})
  const app = await open(wake)
  const ask = (i: number) =>
    app.inject({ method: 'POST', url: '/api/wake', remoteAddress: `203.0.113.${i}`, headers: { 'x-login': `Bearer ${i}` } })
  expect(wake).not.toHaveBeenCalled()
  await Promise.all(Array.from({ length: 200 }, (_, i) => ask(i)))
  expect(wake).toHaveBeenCalledTimes(1)
  expect(wake).toHaveBeenCalledWith()

  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 59_000 })
  await ask(1)
  expect(wake).toHaveBeenCalledTimes(1)
  vi.setSystemTime(Date.now() + 1000)
  await ask(1)
  expect(wake).toHaveBeenCalledTimes(2)
})

test('it takes nothing from the caller', async () => {
  const wake = vi.fn(async () => {})
  const app = await open(wake)
  const sent = await app.inject({ method: 'POST', url: '/api/wake', payload: { sql: 'select pg_sleep(60)' } })
  expect(sent.statusCode).toBe(413)
  expect(wake).not.toHaveBeenCalled()
})
