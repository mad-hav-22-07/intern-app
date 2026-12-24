import type { AskAnswer } from '@shared/contracts/bluebook'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { buildApp } from '../../app'
import { verifyDevToken } from '../../auth'
import { openLocalDb } from '../../db/client'
import { DAILY_LIMIT } from './service'

/* The API as it runs on Lambda, with the key in Secrets Manager. Only the two servers it calls are stand-ins. */

const QUESTION = 'what does optiver ask in the interview'
const OPTIVER = 'bb-2526-optiver-swe'

let secret: string | null
let secretReads = 0
let secretStatus = 200
const secrets = createServer(async (request, response) => {
  await request.toArray()
  secretReads++
  const json = { 'content-type': 'application/x-amz-json-1.1' }
  if (secretStatus !== 200) return response.writeHead(secretStatus, json).end('{"__type":"AccessDeniedException"}')
  if (secret === null) return response.writeHead(400, json).end('{"__type":"ResourceNotFoundException"}')
  response.writeHead(200, json).end(JSON.stringify({ SecretString: secret }))
})

let answer: (key: string, signal: AbortSignal) => Response | Promise<Response>
const claude = async (_url: string, init: RequestInit) =>
  answer(new Headers(init.headers).get('authorization')!.replace('Bearer ', ''), init.signal as AbortSignal)

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'request-id': 'req_1' } })
/** Claude's own words may quote what we sent, so they never go in the log. */
const refused = (status: number, message = `not allowed: ${QUESTION} sk-ant-first`, error_code?: string) => () =>
  json(status, { type: 'error', error: { type: 'some_error', message, details: { error_code } } })
const said = (text: string, stop_reason = 'end_turn') => () =>
  json(200, { stop_reason, content: [{ type: 'text', text }], usage: { input_tokens: 1200, output_tokens: 80 } })
const good = said(JSON.stringify({ answered: true, answer: 'Mental maths.', sourceIds: [OPTIVER] }))

let lines: string[]
let database: Awaited<ReturnType<typeof openLocalDb>>
let app: Awaited<ReturnType<typeof buildApp>>

beforeAll(() => new Promise<void>((resolve) => secrets.listen(0, '127.0.0.1', resolve)))
afterAll(() => {
  secrets.closeAllConnections()
  secrets.close()
})
beforeEach(async () => {
  secret = 'sk-ant-first'
  secretReads = 0
  secretStatus = 200
  answer = good
  lines = []
  vi.stubGlobal('fetch', claude)
  vi.stubEnv('ANTHROPIC_API_KEY', '')
  vi.stubEnv('CLAUDE_KEY_SECRET_ARN', 'arn:aws:secretsmanager:ap-south-1:000000000000:secret:internappClaudeKey')
  vi.stubEnv('AWS_ENDPOINT_URL_SECRETS_MANAGER', `http://127.0.0.1:${(secrets.address() as AddressInfo).port}`)
  vi.stubEnv('AWS_REGION', 'ap-south-1')
  vi.stubEnv('AWS_ACCESS_KEY_ID', 'test')
  vi.stubEnv('AWS_SECRET_ACCESS_KEY', 'test')
  database = await openLocalDb()
  app = await buildApp({ db: database.db, verify: verifyDevToken }, { write: (line) => lines.push(line) })
})
afterEach(async () => {
  await app.close()
  await database.close()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

async function ask() {
  const res = await app.inject({
    method: 'POST',
    url: '/api/bluebook/ask',
    payload: { question: QUESTION },
    headers: { authorization: 'Bearer dev.me23b000' },
  })
  expect(res.statusCode).toBe(200)
  return res.json() as AskAnswer
}

/** Resolves only when the API gives up. */
const silence = (_key: string, signal: AbortSignal) =>
  new Promise<Response>((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)))

const FREE = DAILY_LIMIT
const COUNTED = DAILY_LIMIT - 1
test.each<[string, { claude?: typeof answer; before?: () => void }, string, number]>([
  ['no key yet', { before: () => (secret = null) }, 'no Claude API key yet', FREE],
  ['something else in the secret', { before: () => (secret = 'to do') }, 'no Claude API key yet', FREE],
  ['a secret we may not read', { before: () => (secretStatus = 403) }, "couldn't be read", FREE],
  ['a wrong key', { claude: refused(401) }, 'refused the API key', FREE],
  ['no credits left', { claude: refused(400, 'Your credit balance is too low to access the Anthropic API.') }, 'no API credits left', FREE],
  ['no credits left, by its status', { claude: refused(402) }, 'no API credits left', FREE],
  ['our spend limit', { claude: refused(400, 'You have reached your specified workspace API usage limits.') }, 'spend limit', FREE],
  ["the account's spend limit", { claude: refused(429, 'no', 'enforced_spend_limit_reached') }, 'spend limit', FREE],
  ['a key for something else', { claude: refused(403) }, 'may not be used', FREE],
  ['a wrong model name', { claude: refused(404) }, 'no model with the name', FREE],
  ['a rate limit', { claude: refused(429) }, 'Too many questions', FREE],
  ['an overloaded service', { claude: refused(529) }, 'overloaded', FREE],
  ['an error at Claude', { claude: refused(500) }, 'error of its own', FREE],
  ['no connection', { claude: () => Promise.reject(new TypeError('fetch failed', { cause: new Error(`${QUESTION} sk-ant-first`) })) }, "couldn't be reached", FREE],
  ['a timeout', { claude: silence, before: stopSoon }, 'too long', COUNTED],
  ['a refusal', { claude: said('', 'refusal') }, 'declined', COUNTED],
  ['an answer cut off', { claude: said('{"answered": tr', 'max_tokens') }, 'before the answer was finished', COUNTED],
  ['an answer that is not JSON', { claude: said('Optiver asks mental maths') }, "didn't have the form", COUNTED],
])('%s gives the closest entries, and the log says why', async (_name, given, words, left) => {
  if (given.claude) answer = given.claude
  given.before?.()
  const res = await ask()
  expect(res).toMatchObject({ mode: 'search', answer: null, questionsLeftToday: left })
  expect(res.sources[0].name).toMatch(/^Optiver/)

  const log = lines.join('')
  const errors = lines.map((line) => JSON.parse(line)).filter((line) => line.level >= 50)
  expect(errors).toHaveLength(1)
  expect(errors[0].msg).toContain(words)
  expect(log).not.toMatch(/optiver|mental maths|sk-ant|me23b000/i)
})

function stopSoon() {
  const real = AbortSignal.timeout.bind(AbortSignal)
  vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
    expect(ms).toBeLessThanOrEqual(25_000)
    return real(50)
  })
}

test('when waking the database took most of the time, Claude gets only what is left', async () => {
  // Every answer from a paused database takes a while, and the browser gives up after 40 seconds.
  const now = performance.now.bind(performance)
  let late = 0
  vi.spyOn(performance, 'now').mockImplementation(() => now() + late)
  const timeout = vi.spyOn(AbortSignal, 'timeout')
  const verify = async (token: string) => {
    const who = await verifyDevToken(token)
    late = 34_000
    return who
  }
  await app.close()
  app = await buildApp({ db: database.db, verify }, { write: (line) => lines.push(line) })
  await ask()
  const [[given]] = timeout.mock.calls
  expect(given).toBeLessThanOrEqual(3000)
  expect(given).toBeGreaterThan(0)
})

test('a slow Secrets Manager is part of the same time limit', async () => {
  stopSoon()
  const handlers = secrets.listeners('request')
  secrets.removeAllListeners('request')
  try {
    expect(await ask()).toMatchObject({ mode: 'search' })
    expect(lines.join('')).toContain('too long')
  } finally {
    secrets.closeAllConnections()
    for (const handler of handlers) secrets.on('request', handler as () => void)
  }
})

test('starting up reads no secret, and questions share one read for a few minutes', async () => {
  await app.ready()
  expect(secretReads).toBe(0)
  for (let i = 0; i < 3; i++) expect((await ask()).mode).toBe('ai')
  expect(secretReads).toBe(1)
})

test('a key pasted later works on the next question', async () => {
  secret = null
  expect((await ask()).mode).toBe('search')
  secret = '{"key":"sk-ant-pasted_in-JSON"}'
  let used = ''
  answer = (key) => {
    used = key
    return good()
  }
  expect((await ask()).mode).toBe('ai')
  expect(used).toBe('sk-ant-pasted_in-JSON')
})

test('a replaced key is noticed once the old one is refused, or after five minutes', async () => {
  const keys: string[] = []
  answer = (key) => {
    keys.push(key)
    return key === 'sk-ant-second' && keys.length < 5 ? refused(401)() : good()
  }
  vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2026, 11, 28, 6) })
  await ask()
  secret = 'sk-ant-second'
  await ask()
  vi.setSystemTime(Date.UTC(2026, 11, 28, 6, 5, 1))
  expect((await ask()).mode).toBe('search')
  secret = 'sk-ant-third'
  expect((await ask()).mode).toBe('ai')
  expect(keys).toEqual(['sk-ant-first', 'sk-ant-first', 'sk-ant-second', 'sk-ant-third'])
})
