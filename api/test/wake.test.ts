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

test('a request that waited for the database to wake is marked with how long, and one that didn’t says 0', async () => {
  await migrateAurora(aurora.db)
  const app = await open(async () => {})
  const me = () => app.inject({ url: '/api/me', headers: { authorization: 'Bearer dev.zz24b101' } })
  aurora.sleep(2)
  expect((await me()).statusCode).toBe(200)
  await me()
  const [waited, awake] = samples
  expect(waited.wakeMs).toBeGreaterThanOrEqual(2000)
  expect(waited.wakeMs).toBeLessThanOrEqual(waited.dbMs!)
  expect(awake.wakeMs).toBe(0)
  expect(JSON.parse(log[0])).toMatchObject({ route: 'GET /api/me', wakeMs: waited.wakeMs })
})

test('a request that stopped waiting for the database says so, and one that only waited doesn’t', async () => {
  await migrateAurora(aurora.db)
  const app = await open(async () => {})
  const me = () => app.inject({ url: '/api/me', headers: { authorization: 'Bearer dev.zz24b101' } })
  aurora.sleep(1)
  await me()
  aurora.sleep(100)
  vi.useFakeTimers({ toFake: ['Date'] })
  const asking = me()
  await vi.waitFor(() => expect(aurora.refusalsLeft()).toBeLessThan(100))
  vi.setSystemTime(Date.now() + 36_000)
  expect((await asking).statusCode).toBe(500)
  expect(samples[0]).not.toHaveProperty('wakeFailed')
  expect(samples[1]).toMatchObject({ status: 500, wakeFailed: true })
  expect(samples[1].wakeMs).toBeGreaterThan(35_000)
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
