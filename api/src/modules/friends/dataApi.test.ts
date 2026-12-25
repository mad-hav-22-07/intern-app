import { afterAll, beforeAll, expect, test } from 'vitest'
import { openTestAurora } from '../../../test/aurora'
import { buildApp } from '../../app'
import { verifyDevToken } from '../../auth'
import { migrateAurora } from '../../db/client'

/* Challenges through the real AWS driver, on a stand-in as strict about types as Aurora. */

let aurora: Awaited<ReturnType<typeof openTestAurora>>
let app: Awaited<ReturnType<typeof buildApp>>
beforeAll(async () => {
  aurora = await openTestAurora()
  await migrateAurora(aurora.db)
  app = await buildApp({ db: aurora.db, verify: verifyDevToken })
})
afterAll(async () => {
  await app.close()
  await aurora.close()
})

const as = (roll: string) => async (method: 'GET' | 'POST', path: string, payload?: object) => {
  const reply = await app.inject({ method, url: `/api${path}`, payload, headers: { authorization: `Bearer dev.${roll}` } })
  return { status: reply.statusCode, body: reply.body && reply.json() }
}

test('a challenge can be sent, found again, listed and accepted, and the sixth is refused', async () => {
  const [asha, bala] = [as('zz24b101'), as('zz24b102')]
  const [ashaId, balaId] = [await asha('GET', '/me'), await bala('GET', '/me')].map((r) => r.body.profile.id)
  await asha('POST', '/friends/requests', { userId: balaId })
  await bala('POST', '/friends/requests', { userId: ashaId })
  const send = (examId: string) => asha('POST', '/friends/challenges', { opponentId: balaId, examId, startsInMins: 5 })

  const copies = await Promise.all([send('e1'), send('e1')])
  const { id } = copies[0].body
  expect(copies[1].body.id).toBe(id)
  expect((await bala('GET', '/friends/challenges/updates')).body.challenges).toMatchObject([{ id, startsAt: null }])

  const before = Date.now()
  const accepted = (await bala('POST', `/friends/challenges/${id}/accept`)).body
  expect(Date.parse(accepted.startsAt)).toBeGreaterThanOrEqual(before + 5 * 60_000)
  expect((await bala('POST', `/friends/challenges/${id}/accept`)).body).toEqual(accepted)
  expect((await send('e1')).body).toEqual({ ...accepted, sentByMe: true, opponent: expect.objectContaining({ id: balaId }) })

  for (const paper of ['e2', 'e3', 'e4', 'e5']) expect((await send(paper)).status).toBe(200)
  expect((await send('e6')).status).toBe(429)
})
