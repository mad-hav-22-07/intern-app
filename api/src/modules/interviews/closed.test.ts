import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { indiaDay } from '../../day'
import { buildApp } from '../../app'
import { verifyDevToken } from '../../auth'
import { openLocalDb } from '../../db/client'
import { activityDays, aiUsage, interviews, users } from '../../db/schema'
import { MATERIAL, MATERIAL_KINDS } from '../assistant/material'

vi.mock('@shared/interviewsOpen', () => ({ INTERVIEWS_OPEN: false }))

const askClaude = vi.fn()
let database: Awaited<ReturnType<typeof openLocalDb>>
let app: Awaited<ReturnType<typeof buildApp>>
beforeAll(async () => {
  vi.stubEnv('ANTHROPIC_API_KEY', 'sk-ant-laptop')
  vi.stubGlobal('fetch', askClaude)
  database = await openLocalDb()
  app = await buildApp({ db: database.db, verify: verifyDevToken })
})
afterAll(async () => {
  await app.close()
  await database.close()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const headers = { authorization: 'Bearer dev.me23b000' }
const send = (path: string, payload: object) => app.inject({ method: 'POST', url: `/api/interviews${path}`, payload, headers })

test('while they are closed nobody can start, answer, get a hint or a review, and Claude is never asked', async () => {
  await app.inject({ url: '/api/me', headers })
  const [{ id: userId }] = await database.db.select().from(users)
  // One that was going on when they closed.
  const row = { id: randomUUID(), userId, roundId: 'q-prob', questionIds: ['q-prob-1', 'q-prob-2', 'q-prob-3'], path: [1, 1], calls: 1, counted: true }
  await database.db.insert(interviews).values(row)
  await database.db.insert(activityDays).values({ userId, day: indiaDay(), count: 1 })
  const exchanges = [{ asked: 'How many flips?', hint: null, answer: 'four' }]

  for (const [path, body] of [
    ['', { roundId: 'q-prob', role: 'quant' }],
    [`/${row.id}/turns`, { exchanges }],
    [`/${row.id}/hint`, { exchanges, asked: 'Why four?' }],
    [`/${row.id}/review`, { exchanges }],
  ] as const) {
    const res = await send(path, body)
    expect([path, res.statusCode, res.json().error.code]).toEqual([path, 403, 'interview_closed'])
    expect(res.json().error.message).toContain('Mock interviews are closed')
  }
  expect((await app.inject({ url: '/api/interviews', headers })).statusCode).toBe(403)
  expect((await app.inject({ url: '/api/interviews' })).statusCode).toBe(401)
  expect(askClaude).not.toHaveBeenCalled()
  expect(await database.db.select().from(aiUsage)).toEqual([])

  // What the student did there stays.
  expect(await database.db.select().from(interviews).where(eq(interviews.id, row.id))).toMatchObject([row])
  expect((await app.inject({ url: '/api/me', headers })).json().activity).toEqual({ [indiaDay()]: 1 })
})

test('the assistant isn’t told of them', () => {
  expect(JSON.stringify([MATERIAL_KINDS.mocks, MATERIAL.mocks('quant'), MATERIAL.mocks('consult')])).not.toMatch(/mock interview|and interviews/i)
  expect(MATERIAL.mocks('quant').length).toBeGreaterThan(0)
})
