import type { AssistantEvent } from '@shared/contracts/assistant'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { errorEvent, eventsOf, streamOf } from '../../../test/claude'
import { buildApp } from '../../app'
import { verifyDevToken } from '../../auth'
import { openLocalDb } from '../../db/client'
import { DAILY_LIMIT, TO_STUDENT } from './service'

/* The API as it runs on Lambda, with the key in Secrets Manager. Only the two servers it calls are stand-ins. */

const QUESTION = 'what does optiver ask in the interview'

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
const good = () => streamOf(eventsOf({ text: ['Mental maths.'] }))
const HALF = eventsOf({ text: ['Mental ', 'maths.'] }).slice(0, 6)
const stopped = (stop: string | null) => () => streamOf(eventsOf({ text: ['Mental maths'], stop }))
async function* thenBreaks() {
  yield* HALF
  throw new Error(`socket closed after ${QUESTION}`)
}
/** The time limit, reached as soon as whoever we wait for has stopped answering. */
let clock: AbortController
const untilGivenUp = (signal: AbortSignal) =>
  new Promise<never>((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason))
    setTimeout(() => clock.abort(new DOMException('Out of time', 'TimeoutError')), 50)
  })
async function* thenStalls(signal: AbortSignal) {
  yield* HALF
  await untilGivenUp(signal)
}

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
    url: '/api/assistant',
    payload: { question: QUESTION, history: [] },
    headers: { authorization: 'Bearer dev.me23b000' },
  })
  if (res.statusCode !== 200) return { status: res.statusCode, type: 'refused', message: res.json().error.message }
  return { status: 200, ...(res.body.trimEnd().split('\n').map((line) => JSON.parse(line)).at(-1) as AssistantEvent) }
}
const left = async () => {
  const res = await app.inject({ url: '/api/assistant', headers: { authorization: 'Bearer dev.me23b000' } })
  return res.json().questionsLeftToday
}

const FREE = DAILY_LIMIT
const COUNTED = DAILY_LIMIT - 1
type Given = { claude?: typeof answer; before?: () => void }
test.each<[string, Given, string, forLog: string, number]>([
  ['a wrong key', { claude: refused(401) }, TO_STUDENT.broken, 'refused the API key', FREE],
  ['no credits left', { claude: refused(400, 'Your credit balance is too low to access the Anthropic API.') }, TO_STUDENT.spent, 'no API credits left', FREE],
  ['no credits left, by its status', { claude: refused(402) }, TO_STUDENT.spent, 'no API credits left', FREE],
  ['our spend limit', { claude: refused(400, 'You have reached your specified workspace API usage limits.') }, TO_STUDENT.spent, 'spend limit', FREE],
  ['the account’s spend limit', { claude: refused(429, 'no', 'enforced_spend_limit_reached') }, TO_STUDENT.spent, 'spend limit', FREE],
  ['a key for something else', { claude: refused(403) }, TO_STUDENT.broken, 'may not be used', FREE],
  ['a wrong model name', { claude: refused(404) }, TO_STUDENT.broken, 'no model with the name', FREE],
  ['a request Claude does not take', { claude: refused(400) }, TO_STUDENT.broken, 'refused the request', FREE],
  ['a rate limit', { claude: refused(429) }, TO_STUDENT.busy, 'Too many requests', FREE],
  ['an overloaded service', { claude: refused(529) }, TO_STUDENT.busy, 'overloaded', FREE],
  ['an error at Claude', { claude: refused(500) }, TO_STUDENT.unreachable, 'error of its own', FREE],
  ['no connection', { claude: () => Promise.reject(new TypeError('fetch failed', { cause: new Error(`${QUESTION} sk-ant-first`) })) }, TO_STUDENT.unreachable, 'couldn’t be reached', FREE],
  ['a timeout before the first word', { claude: (_key, signal) => untilGivenUp(signal), before: useClock }, TO_STUDENT.slow, 'too long', COUNTED],
  ['a timeout halfway', { claude: (_key, signal) => streamOf(thenStalls(signal)), before: useClock }, TO_STUDENT.slow, 'too long', COUNTED],
  ['an overload halfway', { claude: () => streamOf([...HALF, errorEvent('overloaded_error', QUESTION)]) }, TO_STUDENT.busy, 'overloaded', COUNTED],
  ['an error at Claude halfway', { claude: () => streamOf([...HALF, errorEvent('api_error', QUESTION)]) }, TO_STUDENT.halfway, 'error of its own', COUNTED],
  ['a connection that drops halfway', { claude: () => streamOf(thenBreaks()) }, TO_STUDENT.halfway, 'broke off', COUNTED],
  ['a stream that just ends halfway', { claude: () => streamOf(HALF) }, TO_STUDENT.halfway, 'Claude', COUNTED],
  ['a refusal', { claude: stopped('refusal') }, TO_STUDENT.declined, 'declined', COUNTED],
  ['a reply cut off', { claude: stopped('max_tokens') }, TO_STUDENT.long, 'length limit', COUNTED],
  ['a reply with no words in it', { claude: () => streamOf(eventsOf({})) }, TO_STUDENT.halfway, 'before the answer was finished', COUNTED],
])('%s tells the student what to do, and the log why', async (_name, given, message, words, remaining) => {
  if (given.claude) answer = given.claude
  given.before?.()
  // The page offers to send it again only where the message says to.
  const canRetry = /send your question again/i.test(message)
  expect(await ask()).toEqual({ status: 200, type: 'failed', message, canRetry, questionsLeftToday: remaining })
  vi.restoreAllMocks()
  expect(await left()).toBe(remaining)
  checkLog(words)
})

test.each<[string, () => void, string, string]>([
  ['no key yet', () => (secret = null), TO_STUDENT.off, 'no Claude API key yet'],
  ['something else in the secret', () => (secret = 'to do'), TO_STUDENT.off, 'no Claude API key yet'],
  ['a secret we may not read', () => (secretStatus = 403), TO_STUDENT.broken, 'couldn’t be read'],
])('%s is said before anything is counted', async (_name, before, message, words) => {
  before()
  expect(await ask()).toEqual({ status: 503, type: 'refused', message })
  checkLog(words)
  secret = 'sk-ant-first'
  secretStatus = 200
  expect(await left()).toBe(FREE)
})

function checkLog(words: string) {
  const errors = lines.map((line) => JSON.parse(line)).filter((line) => line.level >= 50)
  expect(errors).toHaveLength(1)
  expect(errors[0].msg).toContain(words)
  expect(lines.join('')).not.toMatch(/optiver|mental|maths|sk-ant|me23b000/i)
}

test('a failure after a lookup counts, since the first request was paid for', async () => {
  let requests = 0
  answer = () => (requests++ ? refused(529)() : streamOf(eventsOf({ look: [['upcoming_competitions', {}]] })))
  expect(await ask()).toMatchObject({ message: TO_STUDENT.busy, questionsLeftToday: COUNTED })
})

/** Claude refuses with these headers. A wait of 0 keeps the tests fast. */
const busy = (wait = '0', status = 429) => () => {
  const response = refused(status)()
  response.headers.set('retry-after', wait)
  return response
}
/** One answer after the other. Any request after the last gets the good one. */
function inTurn(...answers: (typeof answer)[]) {
  const times: number[] = []
  answer = (...given) => {
    times.push(performance.now())
    return (answers[times.length - 1] ?? good)(...given)
  }
  return times
}
const looksUp = () => streamOf(eventsOf({ look: [['upcoming_competitions', {}]] }))

test.each([429, 529])('after a %s that says how long to wait, a second try answers, and the question counts once', async (status) => {
  const times = inTurn(busy('1', status))
  expect(await ask()).toEqual({ status: 200, type: 'done', questionsLeftToday: COUNTED })
  expect(times).toHaveLength(2)
  expect(times[1] - times[0]).toBeGreaterThan(990)
  expect(await left()).toBe(COUNTED)
})

test('refused twice, it stops, and the question is free', async () => {
  const times = inTurn(busy(), busy(), busy())
  expect(await ask()).toMatchObject({ message: TO_STUDENT.busy, questionsLeftToday: FREE })
  expect(times).toHaveLength(2)
  checkLog('Too many requests')
})

test('all requests of one question share one second try', async () => {
  const times = inTurn(busy(), looksUp, busy(), looksUp)
  expect(await ask()).toMatchObject({ message: TO_STUDENT.busy, questionsLeftToday: COUNTED })
  expect(times).toHaveLength(3)

  // It isn't lost on the first request, and the next question has its own.
  const later = inTurn(looksUp, busy())
  expect(await ask()).toMatchObject({ type: 'done', questionsLeftToday: COUNTED - 1 })
  expect(later).toHaveLength(3)
})

test('a second try that runs out of time counts once, since Claude may have worked on it', async () => {
  useClock()
  const times = inTurn(busy(), (_key, signal) => untilGivenUp(signal))
  expect(await ask()).toMatchObject({ message: TO_STUDENT.slow, questionsLeftToday: COUNTED })
  expect(times).toHaveLength(2)
})

const spent = () => {
  const response = refused(429, 'no', 'enforced_spend_limit_reached')()
  response.headers.set('retry-after', '0')
  return response
}
test.each<[string, (typeof answer)[]]>([
  ['Claude names no waiting time', [refused(429)]],
  ['the waiting time is no number', [busy('soon')]],
  ['the wait leaves too little time for a reply', [busy('21')]],
  ['the credits are used up', [spent]],
  ['the key is refused', [busy('0', 401)]],
  ['Claude had an error of its own', [busy('0', 500)]],
  ['the overload came halfway', [() => streamOf([...HALF, errorEvent('overloaded_error', QUESTION)])]],
  ['some text was sent before a lookup', [() => streamOf(eventsOf({ text: ['Let me look.'], look: [['upcoming_competitions', {}]] })), busy()]],
])('there is no second try when %s', async (_when, answers) => {
  const times = inTurn(...answers)
  expect((await ask()).type).toBe('failed')
  expect(times).toHaveLength(answers.length)
})

function useClock() {
  clock = new AbortController()
  vi.spyOn(AbortSignal, 'timeout').mockReturnValue(clock.signal)
}

test('when waking the database took most of the time, Claude gets only what is left', async () => {
  // Every answer from a paused database takes a while, and the browser gives up after 40 seconds.
  const now = performance.now.bind(performance)
  let late = 0
  vi.spyOn(performance, 'now').mockImplementation(() => now() + late)
  const timeout = vi.spyOn(AbortSignal, 'timeout')
  const verify = async (token: string) => {
    const who = await verifyDevToken(token)
    late = 37_000
    return who
  }
  await app.close()
  app = await buildApp({ db: database.db, verify }, { write: (line) => lines.push(line) })
  const times = inTurn(busy())
  await ask()
  // Not enough for a second try.
  expect(times).toHaveLength(1)
  const [[given]] = timeout.mock.calls
  expect(given).toBeLessThanOrEqual(3000)
  expect(given).toBeGreaterThan(0)
})

test('a slow Secrets Manager is part of the same time limit', async () => {
  useClock()
  const handlers = secrets.listeners('request')
  secrets.removeAllListeners('request')
  secrets.on('request', () => clock.abort())
  try {
    expect(await ask()).toEqual({ status: 503, type: 'refused', message: TO_STUDENT.unreachable })
    checkLog('couldn’t be read')
  } finally {
    secrets.closeAllConnections()
    secrets.removeAllListeners('request')
    for (const handler of handlers) secrets.on('request', handler as () => void)
  }
})

test('starting up reads no secret, and questions share one read for a few minutes', async () => {
  await app.ready()
  expect(secretReads).toBe(0)
  for (let i = 0; i < 3; i++) expect((await ask()).type).toBe('done')
  expect(secretReads).toBe(1)
})

test('a key pasted later works on the next question', async () => {
  secret = null
  expect((await ask()).status).toBe(503)
  secret = '{"key":"sk-ant-pasted_in-JSON"}'
  let used = ''
  answer = (key) => {
    used = key
    return good()
  }
  expect((await ask()).type).toBe('done')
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
  expect((await ask()).type).toBe('failed')
  secret = 'sk-ant-third'
  expect((await ask()).type).toBe('done')
  expect(keys).toEqual(['sk-ant-first', 'sk-ant-first', 'sk-ant-second', 'sk-ant-third'])
})
