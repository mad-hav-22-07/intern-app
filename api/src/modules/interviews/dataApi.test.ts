import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { openTestAurora } from '../../../test/aurora'
import { eventsOf, messageOf, streamOf } from '../../../test/claude'
import { buildApp } from '../../app'
import { verifyDevToken } from '../../auth'
import { migrateAurora } from '../../db/client'

vi.mock('@shared/interviewsOpen', () => ({ INTERVIEWS_OPEN: true }))

/* One interview through the real AWS driver, on a stand-in that refuses what Aurora does. */

const realFetch = globalThis.fetch
let aurora: Awaited<ReturnType<typeof openTestAurora>>
let app: Awaited<ReturnType<typeof buildApp>>
let busy = false
beforeAll(async () => {
  vi.stubEnv('ANTHROPIC_API_KEY', 'sk-ant-laptop')
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url !== 'https://api.anthropic.com/v1/messages') return realFetch(url, init)
    if (busy) return Response.json({ type: 'error', error: { type: 'overloaded_error', message: '' } }, { status: 529 })
    if (JSON.parse(String(init.body)).stream) return streamOf(eventsOf({ text: ['PUSH\nWhy?'] }))
    return Response.json(messageOf(JSON.stringify({ questions: { question1: { ended: 'x', state: 'good', problems: [] } }, works: [], standing: 'x', next: 'x' })))
  })
  aurora = await openTestAurora()
  await migrateAurora(aurora.db)
  app = await buildApp({ db: aurora.db, verify: verifyDevToken })
})
afterAll(async () => {
  await app.close()
  await aurora.close()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const ask = (method: 'GET' | 'POST', path = '', payload?: object) =>
  app.inject({ method, url: `/api/interviews${path}`, payload, headers: { authorization: 'Bearer dev.zz24b101' } })

test('an interview can be started, fail, go on, get a hint and be reviewed', async () => {
  const id = (await ask('POST', '', { roundId: 'projects', role: 'sde' })).json().interviewId
  const exchanges = [{ asked: 'x', hint: null, answer: 'An answer' }]
  busy = true
  expect((await ask('POST', `/${id}/turns`, { exchanges })).body).toContain('interview_busy')
  expect((await ask('GET')).json()).toEqual({ on: true, interviewsLeftToday: 2 })
  busy = false
  expect((await ask('POST', `/${id}/turns`, { exchanges })).body).toBe('{"type":"text","text":"Why?"}\n{"type":"done","next":{"question":1,"followUp":1}}\n')
  expect((await ask('GET')).json()).toEqual({ on: true, interviewsLeftToday: 1 })
  expect((await ask('POST', `/${id}/hint`, { exchanges, asked: 'Why?' })).statusCode).toBe(200)
  expect((await ask('POST', `/${id}/review`, { exchanges })).json()).toMatchObject({ questions: [{ state: 'good' }] })
  expect((await ask('POST', `/${id}/turns`, { exchanges })).json().error.code).toBe('interview_over')
})
