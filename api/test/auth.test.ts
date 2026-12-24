import { FetchError, JwtExpiredError, WaitPeriodNotYetEndedJwkError } from 'aws-jwt-verify/error'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { buildApp } from '../src/app'
import type { Identity } from '../src/auth'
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

test('the site’s own login header wins over the signature CloudFront puts in authorization', async () => {
  const me = (login: string) =>
    t.app.inject({ url: '/api/me', headers: { 'x-login': login, authorization: 'AWS4-HMAC-SHA256 Credential=x' } })
  expect((await me('Bearer dev.zz24b105')).json().profile.rollNo).toBe('ZZ24B105')
  expect((await me('Bearer nope')).statusCode).toBe(401)
})

test('dev logins refuse to start on Lambda', async () => {
  process.env.AWS_LAMBDA_FUNCTION_NAME = 'api'
  await expect(localServices()).rejects.toThrow('not allowed')
  delete process.env.AWS_LAMBDA_FUNCTION_NAME
})

test('nobody is an admin by default', async () => {
  const [row] = await t.db.select().from(users).where(eq(users.isAdmin, true))
  expect(row).toBeUndefined()
})

/** Asks for `/me` with a login that Cognito vouches for as `who`. */
async function signInAs(who: Partial<Identity>) {
  const app = await buildApp({ db: t.db, verify: async () => ({ id: crypto.randomUUID(), email: '', ...who }) })
  const res = await app.inject({ url: '/api/me', headers: { authorization: 'Bearer x' } })
  return { status: res.statusCode, body: res.json() }
}

test('one student gets one account, whatever their inbox accepts', async () => {
  expect((await signInAs({ email: 'zz24b101@smail.iitm.ac.in' })).body.profile.rollNo).toBe('ZZ24B101')
  for (const email of [
    'zz24b101+1@smail.iitm.ac.in',
    'zz24b.101@smail.iitm.ac.in',
    'office@smail.iitm.ac.in',
    'zz24b101@gmail.com',
    'zz24b101@smail.iitm.ac.in.example.com',
  ]) {
    expect((await signInAs({ email })).status, email).toBe(403)
  }
})

test('a name from sign-up follows the profile rules, or the roll number is used', async () => {
  const nameOf = async (email: string, name: string) => (await signInAs({ email, name })).body.profile.name
  expect(await nameOf('zz24b102@smail.iitm.ac.in', ' Asha Rao ')).toBe('Asha Rao')
  expect(await nameOf('zz24b103@smail.iitm.ac.in', 'a'.repeat(2000))).toBe('ZZ24B103')
  expect(await nameOf('zz24b104@smail.iitm.ac.in', 'Asha\nRao')).toBe('ZZ24B104')
})

test.each([
  [new FetchError('https://cognito', 'timed out'), 503],
  [new WaitPeriodNotYetEndedJwkError('waiting'), 503],
  [new JwtExpiredError('expired', 1), 401],
])('%s answers %i', async (error, status) => {
  const app = await buildApp({ db: t.db, verify: () => Promise.reject(error) })
  const res = await app.inject({ url: '/api/me', headers: { authorization: 'Bearer x' } })
  expect(res.statusCode).toBe(status)
})
