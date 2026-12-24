import { createHash } from 'node:crypto'
import { afterEach, expect, test, vi } from 'vitest'
import { api } from './api'
import * as auth from './auth'
import { setToken } from './session'

const reply = (status: number, body?: unknown) =>
  vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status }))

afterEach(() => {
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

test("passes on the server's own error message", async () => {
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
