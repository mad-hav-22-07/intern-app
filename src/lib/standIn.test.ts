import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Fastify from 'fastify'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { openStandIn } from '../../api/src/dev/cognito'

/* The real client in `auth.ts` against the stand-in that `npm run dev` serves. */

const EMAIL = 'zz24b201@smail.iitm.ac.in'
const PASSWORD = 'monsoon2026'

let folder: string
let server: Awaited<ReturnType<typeof start>>

/** Reads the file again, the way restarting `npm run dev` would. */
async function start() {
  const standIn = openStandIn(join(folder, 'cognito.json'))
  const app = Fastify()
  await app.register(standIn.routes)
  return { app, verify: standIn.verify }
}

/** A fresh page load. Passing the same storage twice is the same laptop. */
async function laptop(storage: Storage = window.localStorage) {
  vi.resetModules()
  vi.stubGlobal('localStorage', storage)
  const auth = await import('./auth')
  return { ...auth, token: (await import('./session')).getToken }
}

beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), 'stand-in-'))
  localStorage.clear()
  vi.stubEnv('VITE_COGNITO_REGION', '')
  vi.stubEnv('VITE_COGNITO_CLIENT_ID', '')
  vi.stubEnv('DEV', true)
  vi.spyOn(console, 'log').mockImplementation(() => undefined)
  server = await start()
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const res = await server.app.inject({
      method: 'POST',
      url,
      headers: init.headers as Record<string, string>,
      payload: String(init.body),
    })
    return new Response(res.body, { status: res.statusCode })
  })
})
afterEach(async () => {
  await server.app.close()
  rmSync(folder, { recursive: true })
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

type Auth = Awaited<ReturnType<typeof laptop>>

async function askForCode(auth: Auth, address = 'zz24b201') {
  const result = await auth.startSignUp(address)
  if (!result.ok) throw new Error(result.error)
  return { pending: result.pending, code: result.devCode! }
}

async function register(auth: Auth, name = 'Asha Rao') {
  const { pending, code } = await askForCode(auth)
  expect(await auth.confirmCode(pending, code)).toEqual({ ok: true })
  expect(await auth.finishSignUp(pending, name, PASSWORD)).toEqual({ ok: true })
}

const errorOf = (result: { ok: true } | { ok: false; error: string }) => (result.ok ? '' : result.error)

test('signs up, signs in with the new name, and is still signed in after a restart', async () => {
  const auth = await laptop()
  await register(auth)
  expect(await auth.signIn('ZZ24B201', PASSWORD)).toEqual({ ok: true })
  expect(await server.verify(auth.token()!)).toMatchObject({ email: EMAIL, name: 'Asha Rao' })

  await server.app.close()
  server = await start()
  const reloaded = await laptop()
  expect(await reloaded.restore()).toBe(true)
  reloaded.signOut()
  expect(errorOf(await reloaded.signIn(EMAIL, 'wrongpassword1'))).toContain('don’t match')
  expect(await reloaded.signIn(EMAIL, PASSWORD)).toEqual({ ok: true })
})

test('the account is the one the roll number opens without a password', async () => {
  const auth = await laptop()
  await register(auth)
  await auth.signIn('zz24b201', PASSWORD)
  const registered = await server.verify(auth.token()!)
  expect((await server.verify('dev.zz24b201')).id).toBe(registered.id)
})

test('signing out ends the saved login', async () => {
  const auth = await laptop()
  await register(auth)
  await auth.signIn(EMAIL, PASSWORD)
  const saved = localStorage.getItem('ipd.login.v1')!
  auth.signOut()
  await vi.waitFor(async () => {
    localStorage.setItem('ipd.login.v1', saved)
    expect(await (await laptop()).restore()).toBe(false)
  })
})

test('a tab closed after the code can finish with “Forgot password”', async () => {
  const auth = await laptop()
  const { pending, code } = await askForCode(auth)
  await auth.confirmCode(pending, code)

  const later = await laptop()
  const reset = await later.requestPasswordReset('zz24b201')
  expect(reset).toMatchObject({ ok: true, devCode: expect.stringMatching(/^\d{6}$/) })
  expect(await later.resetPassword(EMAIL, (reset as { devCode: string }).devCode, PASSWORD)).toEqual({ ok: true })
  expect(await later.signIn(EMAIL, PASSWORD)).toEqual({ ok: true })
})

test('a tab closed before the code can start again, and the old code is no use to it', async () => {
  const first = await askForCode(await laptop())
  const auth = await laptop()
  const second = await askForCode(auth)
  if (first.code !== second.code) {
    expect(errorOf(await auth.confirmCode(second.pending, first.code))).toContain('isn’t right')
  }
  expect(await auth.confirmCode(second.pending, second.code)).toEqual({ ok: true })
})

test('signing up twice looks the same until the code proves whose address it is', async () => {
  const auth = await laptop()
  await register(auth)
  const again = await auth.startSignUp('zz24b201')
  const fresh = await auth.startSignUp('zz24b202')
  expect(Object.keys(again)).toEqual(Object.keys(fresh))

  const { pending, code } = await askForCode(auth)
  const wrong = code === '000000' ? '000001' : '000000'
  expect(await auth.confirmCode(pending, wrong)).not.toHaveProperty('hasAccount')
  expect(await auth.confirmCode(pending, code)).toMatchObject({ ok: false, hasAccount: true })
  // The finished account is untouched.
  expect(await auth.signIn(EMAIL, PASSWORD)).toEqual({ ok: true })
})

test('an account prepared by someone else never opens for them', async () => {
  const attacker = await laptop()
  const prepared = await askForCode(attacker)
  const student = await laptop()
  await register(student)
  expect(errorOf(await attacker.finishSignUp(prepared.pending, 'Someone Else', 'attacker2026'))).not.toBe('')
  expect((await attacker.signIn(EMAIL, 'attacker2026')).ok).toBe(false)
  expect((await attacker.signIn(EMAIL, prepared.pending.tempPassword)).ok).toBe(false)
  await student.signIn(EMAIL, PASSWORD)
  expect((await server.verify(student.token()!)).name).toBe('Asha Rao')
})

test('a new code replaces the old one, and five wrong codes stop the guessing', async () => {
  const auth = await laptop()
  const { pending, code } = await askForCode(auth)
  const resent = await auth.resendCode(pending)
  const newest = (resent as { devCode: string }).devCode
  if (newest !== code) expect((await auth.confirmCode(pending, code)).ok).toBe(false)
  const wrong = newest === '000000' ? '000001' : '000000'
  for (let i = 0; i < 5; i++) await auth.confirmCode(pending, wrong)
  expect(errorOf(await auth.confirmCode(pending, newest))).toContain('Too many attempts')
})

test('a code runs out', async () => {
  const auth = await laptop()
  const { pending, code } = await askForCode(auth)
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 25 * 3600_000)
  expect(errorOf(await auth.confirmCode(pending, code))).toContain('expired')
})

test('asking to reset an address with no account gives nothing away on the page', async () => {
  const auth = await laptop()
  expect(await auth.requestPasswordReset('zz24b299')).toEqual({ ok: true })
})

test('passwords are not readable in the saved file', async () => {
  const auth = await laptop()
  await register(auth)
  expect(readFileSync(join(folder, 'cognito.json'), 'utf8')).not.toContain(PASSWORD)
})
