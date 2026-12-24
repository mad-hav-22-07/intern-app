import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { localServices } from '../src/config'
import { users } from '../src/db/schema'
import { createTestApp } from './helpers'

let t: Awaited<ReturnType<typeof createTestApp>>
beforeAll(async () => {
  t = await createTestApp()
})
afterAll(() => t.close())

test('health needs no login', async () => {
  const res = await t.app.inject('/api/health')
  expect(res.json()).toEqual({ ok: true })
})

test.each(['', 'Bearer', 'Bearer nope', 'Bearer dev.admin'])(
  'rejects the login "%s"',
  async (authorization) => {
    const res = await t.app.inject({ url: '/api/me/anything', headers: { authorization } })
    // An unknown address inside the signed-in area must not reveal more than a known one.
    expect([401, 404]).toContain(res.statusCode)
  },
)

test('dev logins refuse to start on Lambda', async () => {
  process.env.AWS_LAMBDA_FUNCTION_NAME = 'api'
  await expect(localServices()).rejects.toThrow('not allowed')
  delete process.env.AWS_LAMBDA_FUNCTION_NAME
})

test('nobody is an admin by default', async () => {
  const [row] = await t.db.select().from(users).where(eq(users.isAdmin, true))
  expect(row).toBeUndefined()
})
