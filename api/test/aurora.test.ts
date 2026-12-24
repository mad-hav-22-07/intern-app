import { migrate } from 'drizzle-orm/pglite/migrator'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, test } from 'vitest'
import { buildApp } from '../src/app'
import { verifyDevToken } from '../src/auth'
import { openTestAurora } from './aurora'

const headers = { authorization: 'Bearer dev.zz24b101' }

test('the first student after a quiet spell waits for the database instead of seeing an error', async () => {
  const { db, pg, close } = await openTestAurora({ asleep: 2 })
  await migrate(drizzle(pg), { migrationsFolder: 'api/drizzle' })
  const app = await buildApp({ db, verify: verifyDevToken })

  const res = await app.inject({ url: '/api/me', headers })
  expect(res.statusCode).toBe(200)
  await close()
}, 10_000)
