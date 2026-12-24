import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { MAX_ATTEMPTS, MAX_CODE, type RoundProblem } from '@shared/contracts/attempts'
import { openTestAurora } from '../../../test/aurora'
import { buildApp } from '../../app'
import { verifyDevToken } from '../../auth'
import { migrateAurora } from '../../db/client'
import { attempts } from '../../db/schema'
import { bank } from '../exams/bank'
import { saveAttempt } from './service'

/* The largest attempts, through the real AWS driver, on a stand-in that refuses what Aurora does. */

let aurora: Awaited<ReturnType<typeof openTestAurora>>
let app: Awaited<ReturnType<typeof buildApp>>
let me: string
beforeAll(async () => {
  aurora = await openTestAurora()
  await migrateAurora(aurora.db)
  app = await buildApp({ db: aurora.db, verify: verifyDevToken })
  me = (await ask('GET', '/me')).body.profile.id
})
afterAll(async () => {
  await app.close()
  await aurora.close()
})

async function ask(method: 'GET' | 'POST', path: string, payload?: object) {
  const reply = await app.inject({ method, url: `/api${path}`, payload, headers: { authorization: 'Bearer dev.zz24b101' } })
  return { status: reply.statusCode, body: reply.json() }
}

const facts = { paperId: 'x', title: 'x', role: 'sde', minutes: 60, score: 0, total: 1, durationSecs: 60 } as const

test('a paper with the 100 longest questions we have can be saved and opened', async () => {
  const size = (q: object) => JSON.stringify(q).length
  const items = Object.values(bank)
    .flat()
    .map(({ text, code, options, answer, explain }) => ({ text, code, options, picked: null, answer, explain }))
    .sort((a, b) => size(b) - size(a))
    .slice(0, 100)
  const id = randomUUID()
  await saveAttempt(aurora.db, me, { ...facts, id, kind: 'mcq', items })
  expect((await ask('GET', `/attempts/${id}`)).body.questions).toEqual(JSON.parse(JSON.stringify(items)))
})

test.each([
  ['plain', 'x'],
  ['three bytes a character', '\u0915'],
  ['all quotes', '"'],
])('programs of the longest length, %s, can be sent and opened', async (_, letter) => {
  const problem: RoundProblem = {
    problemId: 'p1',
    title: 't'.repeat(120),
    submitted: { lang: 'python', code: letter.repeat(MAX_CODE) },
    passed: 1,
    total: 2,
  }
  const id = randomUUID()
  const problems = [problem, problem, problem]
  const round = { id, inChallenge: false, paperId: 'cr3', title: 'x', role: 'sde', minutes: 45, durationSecs: 60, problems }
  for (let i = 0; i < 2; i++) expect((await ask('POST', '/attempts', round)).status).toBe(200)
  expect((await ask('GET', `/attempts/${id}`)).body.problems).toEqual(problems)
})

test('a full list can be read, and one more pushes out the oldest', async () => {
  const problem: RoundProblem = { problemId: 'p1', title: 'x', submitted: null, passed: 0, total: 1 }
  const rows = Array.from({ length: MAX_ATTEMPTS }, () => ({ ...facts, id: randomUUID(), userId: me, kind: 'coding' as const, items: [problem] }))
  await aurora.db.insert(attempts).values(rows)
  await saveAttempt(aurora.db, me, { ...facts, id: randomUUID(), kind: 'coding', items: [problem] })
  expect(await aurora.db.select({ id: attempts.id }).from(attempts)).toHaveLength(MAX_ATTEMPTS)
  expect((await ask('GET', '/attempts')).body).toHaveLength(MAX_ATTEMPTS)
})
