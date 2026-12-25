import awsLambdaFastify from '@fastify/aws-lambda'
import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { buildApp, type App } from '../src/app'
import { verifyDevToken } from '../src/auth'
import { openLocalDb } from '../src/db/client'
import type { RequestSample } from '../src/traffic'

let app: App
let close: () => Promise<void>
let samples: RequestSample[] = []
let log: string[] = []

beforeAll(async () => {
  const local = await openLocalDb()
  close = local.close
  const server = {
    record: (sample: RequestSample) => void samples.push(sample),
    read: () => Promise.reject(new Error('not used here')),
  }
  app = await buildApp({ db: local.db, verify: verifyDevToken, server }, { write: (line) => void log.push(line) })
  app.get('/test/slow', async () => {
    await Promise.all([local.db.execute(sql`select pg_sleep(0.05)`), local.db.execute(sql`select pg_sleep(0.05)`)])
    return {}
  })
  app.get('/test/broken', async () => {
    throw new Error('broken on purpose')
  })
})
beforeEach(() => {
  samples = []
  log = []
})
afterAll(async () => {
  await app.close()
  await close()
})

const headers = { authorization: 'Bearer dev.zz24b201' }

test('a request is measured by its pattern, and says nothing about who asked or for what', async () => {
  await app.inject({ url: '/api/friends/people?q=Lakshmi', headers })
  await app.inject({ url: '/api/forum/posts/0b44a36a-2c94-4b0c-8804-2e07b3084dda', headers })
  await app.inject({
    method: 'POST',
    url: '/api/forum/posts',
    headers,
    payload: { title: 'My private worry', body: 'Nobody should read this', topic: 'general', flair: 'Question' },
  })
  await app.inject({ url: '/api/zz24b201/secret' })

  expect(samples.map((s) => s.route)).toEqual([
    'GET /api/friends/people',
    'GET /api/forum/posts/:id',
    'POST /api/forum/posts',
    'GET unknown address',
  ])
  expect(samples[3].status).toBe(404)

  // One line each, and Fastify's own lines, which hold the full address and the IP, are off.
  expect(log).toHaveLength(4)
  const written = log.join('\n').toLowerCase()
  for (const secret of ['lakshmi', '0b44a36a', 'worry', 'nobody', 'zz24b201', '127.0.0.1', 'bearer']) {
    expect(written).not.toContain(secret)
  }
  expect(JSON.parse(log[0])).toMatchObject({ ...samples[0], msg: 'request' })
})

test('time spent in the database is counted once when two queries run together', async () => {
  await app.inject('/test/slow')
  await app.inject('/api/health')
  const [slow, health] = samples
  expect(slow.dbMs).toBeGreaterThanOrEqual(50)
  expect(slow.dbMs).toBeLessThanOrEqual(slow.ms + 1)
  expect(slow.wakeMs).toBe(0)
  expect(health).not.toHaveProperty('dbMs')
  expect(health).not.toHaveProperty('wakeMs')
})

test('errors and refused requests keep their status', async () => {
  await app.inject('/test/broken')
  await app.inject('/api/me')
  expect(samples.map((s) => s.status)).toEqual([500, 401])
})

test('on Lambda the line is written before the reply leaves, because the copy is frozen after that', async () => {
  const handler = awsLambdaFastify(app, { decorateRequest: false })
  await handler({ httpMethod: 'GET', path: '/api/health', headers: {} } as never, {} as never)
  expect(log).toHaveLength(1)
})
