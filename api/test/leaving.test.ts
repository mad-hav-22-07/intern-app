import { request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { Readable } from 'node:stream'
import { setTimeout as wait } from 'node:timers/promises'
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { buildApp, type App } from '../src/app'
import { verifyDevToken } from '../src/auth'
import { openLocalDb } from '../src/db/client'
import { inMemory, type ServerNumbers } from '../src/modules/admin/memory'
import { eventsOf, streamOf } from './claude'

vi.mock('@shared/interviewsOpen', () => ({ INTERVIEWS_OPEN: true }))

/* A student who closes the page while Claude writes. Only a real connection can close, so this one listens. */

const headers = { authorization: 'Bearer dev.zz24b201', 'content-type': 'application/json' }
const WORDS = ['PUSH\nYou said', ' four.', ' Why?', ' Tell', ' me.']

let app: App
let close: () => Promise<void>
let log: string[] = []
let numbers = inMemory()
let written = 0

beforeAll(async () => {
  vi.stubEnv('ANTHROPIC_API_KEY', 'sk-ant-laptop')
  vi.stubGlobal('fetch', async () => {
    async function* slowly() {
      for (const event of eventsOf({ text: WORDS })) {
        await wait(60)
        written++
        yield event
      }
    }
    return streamOf(slowly())
  })
  const local = await openLocalDb()
  close = local.close
  const server: ServerNumbers = { record: (sample) => numbers.record(sample), read: (range) => numbers.read(range) }
  app = await buildApp({ db: local.db, verify: verifyDevToken, server }, { write: (line) => void log.push(line) })
  app.get('/test/breaks', (_request, reply) => {
    const body = new Readable({ read: () => undefined })
    setTimeout(() => body.destroy(), 10)
    return reply.send(body)
  })
  await app.listen({ port: 0, host: '127.0.0.1' })
})
beforeEach(() => {
  log = []
  written = 0
  numbers = inMemory()
})
afterAll(async () => {
  await app.close()
  await close()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

/** Sends a question or an answer, and leaves after the first piece of the reply, or before it. */
async function leave(path: string, body: object, when: 'before the first word' | 'halfway') {
  const { port } = app.server.address() as AddressInfo
  await new Promise<void>((left) => {
    const asked = request({ port, host: '127.0.0.1', path, method: 'POST', headers })
    asked.on('error', () => undefined)
    const go = () => {
      asked.destroy()
      left()
    }
    if (when === 'halfway') asked.on('response', (reply) => reply.on('error', () => undefined).once('data', go))
    else setTimeout(go, 100)
    asked.end(JSON.stringify(body))
  })
  await wait(700)
}

async function newInterview() {
  const res = await app.inject({ method: 'POST', url: '/api/interviews', headers, payload: { roundId: 'q-prob', role: 'quant' } })
  return `/api/interviews/${res.json().interviewId}/turns`
}
const failures = () => log.map((line) => JSON.parse(line)).filter(({ level }) => level >= 40)

test.each(['before the first word', 'halfway'] as const)('leaving an interview %s is no error, and stops Claude', async (when) => {
  await leave(await newInterview(), { exchanges: [{ asked: 'How many flips?', hint: null, answer: 'four' }] }, when)
  expect(failures()).toEqual([])
  expect((await numbers.read('hour')).errors).toBe(0)
  expect(written).toBeLessThan(eventsOf({ text: WORDS }).length)
})

test('leaving the assistant halfway is no error, and stops Claude', async () => {
  await leave('/api/assistant', { question: 'what does optiver ask', history: [] }, 'halfway')
  expect(failures()).toEqual([])
  expect((await numbers.read('hour')).errors).toBe(0)
  expect(written).toBeLessThan(eventsOf({ text: WORDS }).length)
})

test('a reply that breaks by itself is still an error', async () => {
  const res = await app.inject('/test/breaks')
  expect(res.statusCode).toBe(500)
  expect(failures()).toMatchObject([{ level: 50, msg: 'A request failed' }])
  expect((await numbers.read('hour')).errors).toBe(1)
})
