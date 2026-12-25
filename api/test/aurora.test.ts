import { afterEach, beforeEach, expect, test } from 'vitest'
import { buildApp } from '../src/app'
import { verifyDevToken } from '../src/auth'
import { migrateAurora } from '../src/db/client'
import { seedCompetitions } from '../src/modules/competitions/seed'
import { openTestAurora } from './aurora'

let aurora: Awaited<ReturnType<typeof openTestAurora>>
beforeEach(async () => {
  aurora = await openTestAurora()
})
afterEach(() => aurora.close())

async function get(url: string) {
  const app = await buildApp({ db: aurora.db, verify: verifyDevToken })
  const res = await app.inject({ url, headers: { authorization: 'Bearer dev.zz24b101' } })
  return { status: res.statusCode, body: res.json() }
}

test('a deploy creates the tables and loads the competitions, and can run again', async () => {
  for (let run = 0; run < 2; run++) {
    await migrateAurora(aurora.db)
    await seedCompetitions(aurora.db)
  }
  expect((await get('/api/me')).status).toBe(200)
  expect((await get('/api/competitions')).body.length).toBeGreaterThan(0)
})

test('a deploy waits for a sleeping database, since nothing would ask for it again', async () => {
  aurora.sleep(2)
  await migrateAurora(aurora.db)
  expect(aurora.refusalsLeft()).toBe(0)
  expect((await get('/api/me')).status).toBe(200)
})
