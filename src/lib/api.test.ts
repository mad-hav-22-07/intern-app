import { createHash } from 'node:crypto'
import { afterEach, expect, test, vi } from 'vitest'
import { api, isSaving, type ApiError } from './api'
import * as auth from './auth'
import { setToken } from './session'
import { whyWaiting } from './waiting'

const reply = (status: number, body?: unknown) =>
  vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status }))

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('sends the login token', async () => {
  const fetch = reply(200, { ok: true })
  vi.stubGlobal('fetch', fetch)
  setToken('abc')
  await api.get('/health')
  expect(fetch).toHaveBeenCalledWith(
    '/api/health',
    expect.objectContaining({ headers: { 'x-login': 'Bearer abc' } }),
  )
})

test.each([
  ['a body', () => api.post('/me/items', { title: 'Résumé 🙂' }), '{"title":"Résumé 🙂"}'],
  ['no body', () => api.delete('/friends/1'), ''],
])('a change with %s carries the hash Lambda checks it against', async (_name, send, body) => {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', fetch)
  await send()
  const init = fetch.mock.calls[0][1]
  expect(init.body ?? '').toBe(body)
  expect(init.headers).toMatchObject({
    'x-amz-content-sha256': createHash('sha256').update(body).digest('hex'),
  })
})

test('passes on the server’s own error message', async () => {
  vi.stubGlobal('fetch', reply(409, { error: { code: 'conflict', message: 'Already friends.' } }))
  await expect(api.post('/friends/requests', {})).rejects.toMatchObject({
    status: 409,
    code: 'conflict',
    message: 'Already friends.',
  })
})

test('an empty reply is fine', async () => {
  vi.stubGlobal('fetch', reply(204))
  await expect(api.delete('/friends/1')).resolves.toBeUndefined()
})

test('renews an expired login before sending, not after a refusal', async () => {
  const fetch = reply(200, {})
  vi.stubGlobal('fetch', fetch)
  setToken('expired')
  vi.spyOn(auth, 'restore').mockImplementation(async () => {
    setToken('renewed')
    return true
  })
  await api.get('/me')
  expect(fetch).toHaveBeenCalledWith(
    '/api/me',
    expect.objectContaining({ headers: { 'x-login': 'Bearer renewed' } }),
  )
})

const BREAKS = 'breaks here'
const inPieces = (...pieces: string[]) =>
  vi.fn(async () => {
    const body = new ReadableStream<string>({
      pull(controller) {
        const piece = pieces.shift()
        if (piece === undefined) controller.close()
        else if (piece === BREAKS) controller.error(new TypeError('network error'))
        else controller.enqueue(piece)
      },
    })
    return new Response(body.pipeThrough(new TextEncoderStream()))
  })
async function linesOf(path: string) {
  const lines: unknown[] = []
  for await (const line of api.stream(path, {}, new AbortController().signal)) lines.push(line)
  return lines
}

test('a stream gives whole lines, however the network cut them up', async () => {
  const fetch = inPieces('{"n":1}\n{"n', '":2,"text":"Rés', 'umé 🙂"}\n', '{"n":3}\n')
  vi.stubGlobal('fetch', fetch)
  setToken('abc')
  expect(await linesOf('/assistant')).toEqual([{ n: 1 }, { n: 2, text: 'Résumé 🙂' }, { n: 3 }])
  expect(fetch).toHaveBeenCalledWith(
    '/api/assistant',
    expect.objectContaining({
      method: 'POST',
      body: '{}',
      headers: {
        'x-login': 'Bearer abc',
        'content-type': 'application/json',
        'x-amz-content-sha256': createHash('sha256').update('{}').digest('hex'),
      },
    }),
  )
})

test('a stream that is refused, or that breaks, is an error with what to do', async () => {
  vi.stubGlobal('fetch', reply(429, { error: { code: 'daily_limit', message: 'No questions left.' } }))
  await expect(linesOf('/assistant')).rejects.toMatchObject({ status: 429, message: 'No questions left.' })
  vi.stubGlobal('fetch', inPieces('{"n":1}\n', BREAKS))
  await expect(linesOf('/assistant')).rejects.toMatchObject({ code: 'offline', message: expect.stringContaining('connection dropped') })
})

/* Asking again. Time is made up here, so none of these wait. */

const FULL = '{"Reason":"ConcurrentInvocationLimitExceeded","Type":"User","message":"Rate Exceeded."}'
const full = () => new Response(FULL, { status: 429 })
const refusal = (status: number, code: string, message = 'Said by us.') => () =>
  new Response(JSON.stringify({ error: { code, message } }), { status })
const waking = refusal(503, 'database_waking', 'Still starting up.')
const saved = () => new Response('{"saved":true}')

/** Gives these answers in turn, then the last one for ever. `at` is when each try came, in ms from the first. */
function answers(...replies: (() => Response | Promise<Response>)[]) {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  vi.spyOn(auth, 'restore').mockResolvedValue(true)
  // The browser works out the hash of a save beside our code, in real time, and the made-up clock would run ahead of it.
  vi.spyOn(crypto.subtle, 'digest').mockImplementation(async (_, data) =>
    Uint8Array.from(createHash('sha256').update(data as Uint8Array).digest()).buffer)
  const at: number[] = []
  const from = Date.now()
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => {
    at.push(Date.now() - from)
    return (replies.length > 1 ? replies.shift()! : replies[0])()
  })
  vi.stubGlobal('fetch', fetch)
  return { at, fetch }
}
/** How it went in the end. */
async function outcome(work: Promise<unknown>) {
  let result: object | undefined
  void work.then((value) => (result = { value }), ({ code, message }: ApiError) => (result = { code, message }))
  while (!result) await vi.advanceTimersByTimeAsync(100)
  // Nothing may come after the answer.
  await vi.advanceTimersByTimeAsync(100_000)
  return result
}

test('a save that Lambda had no room for is sent again, the same each time, until it is taken', async () => {
  const { fetch } = answers(full, full, full, saved)
  expect(await outcome(api.post('/me/activity', { kind: 'manual' }))).toEqual({ value: { saved: true } })
  expect(fetch).toHaveBeenCalledTimes(4)
  for (const [url, init] of fetch.mock.calls) expect([url, init.body]).toEqual(['/api/me/activity', '{"kind":"manual"}'])
})

test('after three more tries the student hears that the site is full, not that something broke', async () => {
  const { fetch } = answers(full)
  expect(await outcome(api.get('/me'))).toMatchObject({ code: 'site_busy', message: expect.stringContaining('Wait a minute') })
  expect(fetch).toHaveBeenCalledTimes(4)
})

/** What API Gateway says by itself when Lambda gives it nothing to pass on. `lambda` is the status Lambda gave it. */
const noAnswer = (lambda: string, status = 500) => () =>
  new Response(JSON.stringify({ message: 'The site could not answer.', lambda }), { status })

test('through API Gateway, a save goes again only when Lambda had no room for it', async () => {
  const full = answers(noAnswer('429'), noAnswer('429', 504), saved)
  expect(await outcome(api.post('/me/activity', { kind: 'manual' }))).toEqual({ value: { saved: true } })
  expect(full.fetch).toHaveBeenCalledTimes(3)
  // It ran and broke off, or AWS left the status out. The save may be there already.
  for (const lambda of ['200', '', '-', '$context.integrationStatus']) {
    const unsure = answers(noAnswer(lambda), saved)
    expect(await outcome(api.post('/me/activity', { kind: 'manual' }))).toMatchObject({ code: 'unknown' })
    expect(unsure.fetch).toHaveBeenCalledTimes(1)
  }
})

test('through API Gateway, a request that changes nothing goes again after any answer that is not ours', async () => {
  for (const refusal of [noAnswer('429'), noAnswer('200', 502), noAnswer(''), () => new Response('{"message":"Too Many Requests"}', { status: 429 })]) {
    const { fetch } = answers(refusal, saved)
    expect(await outcome(api.get('/me'))).toEqual({ value: { saved: true } })
    expect(fetch).toHaveBeenCalledTimes(2)
  }
})

test.each([
  ['shortest', 0, [500, 1500, 3000]],
  ['longest', 1, [3000, 9000, 18_000]],
])('students refused together come back at different times, at the %s after these', async (_name, random, expected) => {
  vi.spyOn(Math, 'random').mockReturnValue(random)
  const { at } = answers(full)
  await outcome(api.get('/me'))
  expect(at).toEqual([0, ...expected])
})

test.each([
  ['a daily limit of ours', refusal(429, 'daily_limit')],
  ['240 requests in a minute', refusal(429, 'bad_request')],
  ['Claude being out of reach', refusal(503, 'feedback_unreachable')],
  ['a mistake of ours', refusal(500, 'server_error')],
  ['a crash, which says nothing about what was saved', () => new Response('Internal Server Error', { status: 502 })],
  ['a 503 that isn’t from us', () => new Response('{"message":null}', { status: 503 })],
  ['a dropped connection', () => Promise.reject(new TypeError('Failed to fetch'))],
  [
    'a 429 that broke off before it said whose it is',
    () => new Response(new ReadableStream({ start: (it) => it.error(new TypeError('network error')) }), { status: 429 }),
  ],
])('%s is never asked for twice', async (_what, answer) => {
  const { fetch } = answers(answer, saved)
  expect(await outcome(api.post('/feedback', {}))).toHaveProperty('code')
  expect(fetch).toHaveBeenCalledTimes(1)
})

test('while the database wakes, a request comes back every few seconds, and gives up after a minute', async () => {
  const { at, fetch } = answers(waking, waking, waking, waking, waking, waking, saved)
  expect(await outcome(api.put('/me/items', {}))).toEqual({ value: { saved: true } })
  expect(fetch).toHaveBeenCalledTimes(7)
  for (const [i, time] of at.slice(1).entries()) {
    expect(time - at[i]).toBeGreaterThanOrEqual(2000)
    expect(time - at[i]).toBeLessThanOrEqual(4000)
  }

  const never = answers(waking)
  expect(await outcome(api.get('/me'))).toEqual({ code: 'database_waking', message: 'Still starting up.' })
  expect(never.at.at(-1)).toBeGreaterThan(55_000)
  expect(never.at.at(-1)).toBeLessThanOrEqual(60_000)
})

test('a full site and a sleeping database can come one after the other', async () => {
  const { fetch } = answers(full, full, waking, full, full, full, waking, saved)
  expect(await outcome(api.get('/me'))).toEqual({ value: { saved: true } })
  expect(fetch).toHaveBeenCalledTimes(8)
})

test('the time limit is for each try, not for all of them', async () => {
  const limit = vi.spyOn(AbortSignal, 'timeout')
  const { fetch } = answers(waking, waking, saved)
  await outcome(api.get('/me'))
  expect(limit.mock.calls).toEqual([[40_000], [40_000], [40_000]])
  expect(new Set(fetch.mock.calls.map(([, init]) => init.signal)).size).toBe(3)
})

test('leaving the page stops the asking', async () => {
  const { fetch } = answers(waking)
  const leaving = new AbortController()
  const asking = outcome(api.get('/exams', leaving.signal))
  setTimeout(() => leaving.abort(), 100)
  expect(await asking).toMatchObject({ code: 'stopped' })
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(whyWaiting()).toBeNull()
})

test('leaving cuts off a page that is loading, but lets a save that is on its way finish', async () => {
  const { fetch } = answers(saved)
  const leaving = new AbortController()
  await Promise.all([api.get('/exams', leaving.signal), api.post('/forum/posts', {}, leaving.signal)])
  leaving.abort()
  expect(fetch.mock.calls.map(([, init]) => [init.method, init.signal!.aborted])).toEqual([['GET', true], ['POST', false]])
})

test('what one student asked for is never sent as the next one', async () => {
  setToken('first')
  const { fetch } = answers(waking)
  const asking = outcome(api.post('/me/activity', { kind: 'manual' }))
  setTimeout(() => {
    setToken(null)
    setToken('second')
  }, 500)
  expect(await asking).toMatchObject({ code: 'stopped' })
  expect(fetch).toHaveBeenCalledTimes(1)
})

test('a question to Claude is asked again only while no part of the reply has come', async () => {
  const refused = answers(full, waking, inPieces('{"n":1}\n'))
  expect(await outcome(linesOf('/assistant'))).toEqual({ value: [{ n: 1 }] })
  expect(refused.fetch).toHaveBeenCalledTimes(3)

  const broken = answers(full, inPieces('{"n":1}\n', BREAKS), inPieces('{"n":2}\n'))
  expect(await outcome(linesOf('/assistant'))).toMatchObject({ code: 'offline' })
  expect(broken.fetch).toHaveBeenCalledTimes(2)
})

test('stopping a question while it waits for its turn stops it there', async () => {
  const { fetch } = answers(full)
  const stop = new AbortController()
  setTimeout(() => stop.abort(), 100)
  expect(await outcome(api.stream('/assistant', {}, stop.signal).next())).toMatchObject({ code: 'stopped' })
  expect(fetch).toHaveBeenCalledTimes(1)
})

test('a wait is mentioned only once it is long enough to notice, and until it is over', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
  answers(full, saved)
  const short = api.get('/me')
  await vi.advanceTimersByTimeAsync(1700)
  expect(whyWaiting()).toBeNull()
  await vi.advanceTimersByTimeAsync(100)
  await short

  answers(full, full, waking, waking, saved)
  const long = api.get('/me')
  await vi.advanceTimersByTimeAsync(2100)
  expect(whyWaiting()).toBe('busy')
  await vi.advanceTimersByTimeAsync(4000)
  expect(whyWaiting()).toBe('waking')
  await vi.advanceTimersByTimeAsync(60_000)
  await long
  expect(whyWaiting()).toBeNull()
})

test('a check that nobody asked for waits its turn without a word', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
  const { fetch } = answers(full, waking, saved)
  const check = api.get('/friends/challenges/updates', undefined, true)
  await vi.advanceTimersByTimeAsync(2100)
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(whyWaiting()).toBeNull()
  await vi.advanceTimersByTimeAsync(4000)
  expect(await check).toEqual({ saved: true })
})

test('a reply from Claude counts as a save until it ends, breaks off or is stopped, so no reload cuts it off', async () => {
  vi.stubGlobal('fetch', inPieces('{"n":1}\n', '{"n":2}\n'))
  const whole = api.stream('/assistant', {}, new AbortController().signal)
  await whole.next()
  expect(isSaving()).toBe(true)
  await whole.next()
  await whole.next()
  expect(isSaving()).toBe(false)

  vi.stubGlobal('fetch', inPieces('{"n":1}\n', BREAKS))
  await expect(linesOf('/assistant')).rejects.toThrow()
  expect(isSaving()).toBe(false)

  const stop = new AbortController()
  answers(full)
  setTimeout(() => stop.abort(), 100)
  await outcome(api.stream('/assistant', {}, stop.signal).next())
  expect(isSaving()).toBe(false)
})
