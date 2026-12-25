import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { buildApp } from '../src/app'
import { verifyDevToken } from '../src/auth'
import { migrateAurora } from '../src/db/client'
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
const open = () =>
  buildApp({ db: aurora.db, verify: verifyDevToken, server }, { write: (line) => void log.push(line) })

test('a request that waited for the database to wake is marked with how long, and one that didn’t says 0', async () => {
  await migrateAurora(aurora.db)
  const app = await open()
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
  const app = await open()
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
