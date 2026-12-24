import { afterAll, beforeAll, expect, test } from 'vitest'
import { buildApp } from '../src/app'
import { openLocalDb } from '../src/db/client'

// Cognito's own form: a 7 where a version belongs, and any digit where the variant does.
const ASHA = 'a1c3bd5a-b0d1-7053-2cf8-6f0d3a4b5c6d'
const BALA = 'c1d3cd0a-3011-7034-f8b6-5a1d2e3f4a5b'

let local: Awaited<ReturnType<typeof openLocalDb>>
let app: Awaited<ReturnType<typeof buildApp>>
beforeAll(async () => {
  local = await openLocalDb()
  app = await buildApp({
    db: local.db,
    verify: async (id) => ({ id, email: `${id === ASHA ? 'zz24b101' : 'zz24b102'}@smail.iitm.ac.in` }),
  })
})
afterAll(async () => {
  await app.close()
  await local.close()
})

const as = (id: string, method: 'GET' | 'POST', url: string, payload?: object) =>
  app.inject({ method, url, payload, headers: { authorization: `Bearer ${id}` } })

test('students with ids as Cognito makes them can load the site, become friends and look back at a paper', async () => {
  expect((await as(ASHA, 'GET', '/api/me')).json().profile.id).toBe(ASHA)
  expect((await as(BALA, 'GET', '/api/me')).statusCode).toBe(200)
  expect((await as(ASHA, 'POST', '/api/friends/requests', { userId: BALA })).statusCode).toBeLessThan(300)
  expect((await as(BALA, 'POST', '/api/friends/requests', { userId: ASHA })).statusCode).toBeLessThan(300)
  expect((await as(ASHA, 'GET', '/api/friends')).json().friends).toHaveLength(1)
  expect((await as(ASHA, 'GET', `/api/friends/${BALA}`)).statusCode).toBe(200)
  const paper = (await as(ASHA, 'POST', '/api/exams/e4/start', {})).json()
  const answers = paper.questions.map(() => null)
  expect((await as(ASHA, 'POST', '/api/exams/e4/submit', { ...paper, answers, durationSecs: 60 })).statusCode).toBe(200)
  expect((await as(ASHA, 'GET', `/api/attempts/${paper.seed}`)).statusCode).toBe(200)
})
