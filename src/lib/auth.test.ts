import { afterEach, beforeEach, expect, test, vi } from 'vitest'

/*
 * These run against a stand-in for Cognito that follows AWS's API reference. They have not been run
 * against a real user pool.
 */

type Call = { action: string; body: Record<string, unknown> }
let calls: Call[]
let answer: (call: Call) => Response | Error

const EMAIL = 'me23b042@smail.iitm.ac.in'
const PASSWORD = 'monsoon2026'
const HOUR = 3600

/** A token with real timestamps and no real signature. */
const idToken = (label: string, iat = Math.floor(Date.now() / 1000)) =>
  `h.${btoa(JSON.stringify({ iat, exp: iat + HOUR, label })).replaceAll('=', '')}.s`

const ok = (body?: object) => new Response(body ? JSON.stringify(body) : '')
const refused = (type: string, message = '') =>
  new Response(JSON.stringify({ __type: type, message }), { status: 400 })
const tokens = (label: string, RefreshToken?: string) =>
  ok({ AuthenticationResult: { IdToken: idToken(label), AccessToken: 'a', ExpiresIn: HOUR, RefreshToken }, ChallengeParameters: {} })

/** Loads the modules fresh, the way a page load would. */
async function loadAuth({ clientId = 'client1', dev = true } = {}) {
  vi.resetModules()
  vi.stubEnv('VITE_COGNITO_REGION', 'ap-south-1')
  vi.stubEnv('VITE_COGNITO_CLIENT_ID', clientId)
  vi.stubEnv('DEV', dev)
  return { auth: await import('./auth'), session: await import('./session') }
}

beforeEach(() => {
  calls = []
  localStorage.clear()
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    expect(url).toBe('https://cognito-idp.ap-south-1.amazonaws.com/')
    const headers = init.headers as Record<string, string>
    expect(headers['content-type']).toBe('application/x-amz-json-1.1')
    const call = {
      action: headers['x-amz-target'].replace('AWSCognitoIdentityProviderService.', ''),
      body: JSON.parse(String(init.body)),
    }
    calls.push(call)
    const reply = answer(call)
    if (reply instanceof Error) throw reply
    return reply
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

test('signs in, and signs back in after a page reload', async () => {
  answer = () => tokens('first', 'refresh1')
  const { auth, session } = await loadAuth()
  expect(await auth.signIn(` ${EMAIL.toUpperCase()} `, PASSWORD)).toEqual({ ok: true })
  expect(calls[0]).toEqual({
    action: 'InitiateAuth',
    body: {
      ClientId: 'client1',
      AuthFlow: 'USER_PASSWORD_AUTH',
      AuthParameters: { USERNAME: EMAIL, PASSWORD },
    },
  })
  expect(session.getToken()).toBe(idToken('first'))
  expect(JSON.stringify(localStorage)).not.toContain(PASSWORD)

  // A refresh answers without a new refresh token, so the old one must be kept.
  answer = () => tokens('second')
  const reloaded = await loadAuth()
  expect(await reloaded.auth.restore()).toBe(true)
  expect(calls[1].body).toEqual({
    ClientId: 'client1',
    AuthFlow: 'REFRESH_TOKEN_AUTH',
    AuthParameters: { REFRESH_TOKEN: 'refresh1' },
  })
  expect(reloaded.session.getToken()).toBe(idToken('second'))
  expect(reloaded.auth.hasLogin()).toBe(true)
})

test('refreshes the token before it runs out, even if the laptop clock is wrong', async () => {
  vi.useFakeTimers()
  const serverNow = Math.floor(Date.now() / 1000) - 5 * HOUR
  answer = () =>
    ok({ AuthenticationResult: { IdToken: idToken(`t${calls.length}`, serverNow), RefreshToken: 'refresh1' } })
  const { auth, session } = await loadAuth()
  await auth.signIn(EMAIL, PASSWORD)
  const stop = auth.watchSession(() => expect.unreachable())
  await vi.advanceTimersByTimeAsync(54 * 60_000)
  expect(calls).toHaveLength(1)
  await vi.advanceTimersByTimeAsync(2 * 60_000)
  expect(calls).toHaveLength(2)
  expect(session.getToken()).toBe(idToken('t2', serverNow))
  stop()
})

test('several requests at once share one refresh', async () => {
  localStorage.setItem('ipd.login.v1', 'refresh1')
  answer = () => tokens('one')
  const { auth } = await loadAuth()
  expect(await Promise.all([auth.restore(), auth.restore(), auth.restore()])).toEqual([true, true, true])
  expect(calls).toHaveLength(1)
})

test('a revoked login signs out, but a dropped connection does not', async () => {
  localStorage.setItem('ipd.login.v1', 'refresh1')
  answer = () => new TypeError('network')
  const { auth } = await loadAuth()
  await expect(auth.restore()).rejects.toThrow("Can't reach the sign-in service")
  expect(auth.hasLogin()).toBe(true)

  answer = () => refused('NotAuthorizedException', 'Refresh Token has been revoked')
  expect(await auth.restore()).toBe(false)
  expect(auth.hasLogin()).toBe(false)
})

test('signing out while a refresh is on its way stays signed out', async () => {
  localStorage.setItem('ipd.login.v1', 'refresh1')
  const { auth, session } = await loadAuth()
  answer = (c) => (c.action === 'RevokeToken' ? ok() : tokens('late'))
  const restoring = auth.restore()
  auth.signOut()
  expect(await restoring).toBe(false)
  expect(session.getToken()).toBeNull()
  expect(calls.at(-1)).toEqual({ action: 'RevokeToken', body: { ClientId: 'client1', Token: 'refresh1' } })
})

test.each([
  ['NotAuthorizedException', 'Incorrect username or password.', "don't match"],
  ['UserNotFoundException', 'User does not exist.', "don't match"],
  ['com.amazon.coral#NotAuthorizedException:http://x', '', "don't match"],
  ['NotAuthorizedException', 'Password attempts exceeded', 'Too many attempts'],
  ['TooManyRequestsException', '', 'Too many attempts'],
  ['InternalErrorException', '', "isn't working"],
])('sign-in turns %s (%s) into a readable message', async (type, message, shown) => {
  answer = () => refused(type, message)
  const { auth } = await loadAuth()
  const result = await auth.signIn(EMAIL, PASSWORD)
  expect(result).toMatchObject({ ok: false, error: expect.stringContaining(shown) })
  expect(auth.hasLogin()).toBe(false)
})

test('an unconfirmed account is sent to the code step', async () => {
  answer = () => refused('UserNotConfirmedException')
  const { auth } = await loadAuth()
  expect(await auth.signIn(EMAIL, PASSWORD)).toMatchObject({ ok: false, needsCode: true })
})

test('sign-up sends the name and email, and hides that an account exists', async () => {
  answer = () => ok({ UserConfirmed: false, UserSub: 'x' })
  const { auth } = await loadAuth()
  const input = { email: EMAIL, password: PASSWORD, name: ' Asha Rao ' }
  const fresh = await auth.signUp(input)
  expect(calls[0]).toEqual({
    action: 'SignUp',
    body: {
      ClientId: 'client1',
      Username: EMAIL,
      Password: PASSWORD,
      UserAttributes: [
        { Name: 'email', Value: EMAIL },
        { Name: 'name', Value: 'Asha Rao' },
      ],
    },
  })
  answer = () => refused('UsernameExistsException', 'User already exists')
  expect(await auth.signUp(input)).toEqual(fresh)
})

test('sign-up refuses other domains and weak passwords without asking Cognito', async () => {
  const { auth } = await loadAuth()
  const input = { email: EMAIL, password: PASSWORD, name: 'Asha Rao' }
  expect((await auth.signUp({ ...input, email: 'asha@gmail.com' })).ok).toBe(false)
  expect((await auth.signUp({ ...input, email: 'asha@smail.iitm.ac.in.evil.com' })).ok).toBe(false)
  for (const password of ['short1', 'onlyletters', 'password12345', 'has a space 1']) {
    expect((await auth.signUp({ ...input, password })).ok).toBe(false)
  }
  expect(calls).toHaveLength(0)
})

test('a reset looks the same whether or not the address has an account', async () => {
  const { auth } = await loadAuth()
  const results = []
  for (const reply of [
    ok({ CodeDeliveryDetails: {} }),
    refused('UserNotFoundException'),
    refused('InvalidParameterException', 'no registered/verified email'),
  ]) {
    answer = () => reply
    results.push(await auth.requestPasswordReset(EMAIL))
  }
  expect(results).toEqual([{ ok: true }, { ok: true }, { ok: true }])
  answer = () => refused('LimitExceededException')
  expect((await auth.requestPasswordReset(EMAIL)).ok).toBe(false)
})

test('codes: a wrong one, an expired one, and an account that is already confirmed', async () => {
  const { auth } = await loadAuth()
  answer = () => refused('CodeMismatchException')
  const wrong = await auth.confirmSignUp(EMAIL, '123456')
  expect(wrong).toMatchObject({ error: expect.stringContaining("isn't right") })
  answer = () => refused('NotAuthorizedException', 'User cannot be confirmed. Current status is CONFIRMED')
  expect(await auth.confirmSignUp(EMAIL, '123456')).toEqual(wrong)
  answer = () => refused('ExpiredCodeException')
  expect(await auth.resetPassword(EMAIL, '123456', PASSWORD)).toMatchObject({
    error: expect.stringContaining('expired'),
  })
  answer = () => ok()
  expect(await auth.resetPassword(EMAIL, ' 123456 ', PASSWORD)).toEqual({ ok: true })
  expect(calls.at(-1)).toEqual({
    action: 'ConfirmForgotPassword',
    body: { ClientId: 'client1', Username: EMAIL, ConfirmationCode: '123456', Password: PASSWORD },
  })
})

test('without Cognito, a roll number is enough in development and nothing works in production', async () => {
  const dev = await loadAuth({ clientId: '' })
  expect((await dev.auth.signIn('dean', '')).ok).toBe(false)
  expect(await dev.auth.signIn('ME23B042', '')).toEqual({ ok: true })
  expect(await dev.auth.restore()).toBe(true)
  expect(dev.session.getToken()).toBe('dev.me23b042')

  const live = await loadAuth({ clientId: '', dev: false })
  expect(live.auth.isDevSignIn).toBe(false)
  expect((await live.auth.signIn('ME23B042', '')).ok).toBe(false)
  expect(await live.auth.restore()).toBe(false)
  expect(live.session.getToken()).toBeNull()
  expect(calls).toHaveLength(0)
})
