import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

/*
 * These run against a stand-in for Cognito that follows AWS's API reference. They have not been run
 * against a real user pool.
 */

type Call = { action: string; body: Record<string, unknown> }
let calls: Call[]
let answer: (call: Call) => Response | Error

const EMAIL = 'me23b000@smail.iitm.ac.in'
const PASSWORD = 'monsoon2026'
const HOUR = 3600

/** A token with real timestamps and no real signature. */
const idToken = (label: string, iat = Math.floor(Date.now() / 1000)) =>
  `h.${btoa(JSON.stringify({ iat, exp: iat + HOUR, label })).replaceAll('=', '')}.s`

const ok = (body?: object) => new Response(body ? JSON.stringify(body) : '')
const refused = (type: string, message = '') =>
  new Response(JSON.stringify({ __type: type, message }), { status: 400 })
const tokens = (label: string, RefreshToken?: string) =>
  ok({ AuthenticationResult: { IdToken: idToken(label), AccessToken: 'access1', ExpiresIn: HOUR, RefreshToken }, ChallengeParameters: {} })
const sent = () => ok({ CodeDeliveryDetails: { AttributeName: 'email', DeliveryMedium: 'EMAIL', Destination: 'm***@s***' } })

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
  document.head.innerHTML = ''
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
  await expect(auth.restore()).rejects.toThrow('Can’t reach the sign-in service')
  expect(auth.hasLogin()).toBe(true)

  answer = () => refused('NotAuthorizedException', 'Refresh Token has been revoked')
  expect(await auth.restore()).toBe(false)
  expect(auth.hasLogin()).toBe(false)
})

test('a login that has ended signs the tab out, even if another part of the site finds out first', async () => {
  localStorage.setItem('ipd.login.v1', 'refresh1')
  answer = () => refused('NotAuthorizedException', 'Refresh Token has expired')
  const { auth } = await loadAuth()
  const onSignedOut = vi.fn()
  const stop = auth.watchSession(onSignedOut)
  // As every request does, the timer for challenges included.
  await auth.restore()
  expect(onSignedOut).toHaveBeenCalledOnce()
  stop()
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
  ['NotAuthorizedException', 'Incorrect username or password.', 'don’t match'],
  ['UserNotFoundException', 'User does not exist.', 'don’t match'],
  ['com.amazon.coral#NotAuthorizedException:http://x', '', 'don’t match'],
  ['NotAuthorizedException', 'Password attempts exceeded', 'Too many attempts'],
  ['TooManyRequestsException', '', 'Too many attempts'],
  ['InternalErrorException', '', 'isn’t working'],
])('sign-in turns %s (%s) into a readable message', async (type, message, shown) => {
  answer = () => refused(type, message)
  const { auth } = await loadAuth()
  const result = await auth.signIn(EMAIL, PASSWORD)
  expect(result).toMatchObject({ ok: false, error: expect.stringContaining(shown) })
  expect(auth.hasLogin()).toBe(false)
})

type Auth = Awaited<ReturnType<typeof loadAuth>>['auth']

async function askForCode(auth: Auth, address = 'ME23B000') {
  answer = sent
  const result = await auth.startSignUp(address)
  if (!result.ok) throw new Error(result.error)
  return result.pending
}

test('sign-up emails a code before it asks for a name or password', async () => {
  const { auth } = await loadAuth()
  const pending = await askForCode(auth, ' ME23B000 ')
  expect(pending.email).toBe(EMAIL)
  expect(calls).toEqual([
    {
      action: 'SignUp',
      body: {
        ClientId: 'client1',
        Username: pending.username,
        Password: pending.tempPassword,
        UserAttributes: [{ Name: 'email', Value: EMAIL }],
      },
    },
  ])
  // Cognito refuses a username that looks like an email when email is an alias.
  expect(pending.username).not.toContain('@')
  expect(JSON.stringify([localStorage, sessionStorage])).not.toContain(pending.tempPassword)
})

test('each sign-up has its own username and password, so nobody can prepare one for someone else', async () => {
  const { auth } = await loadAuth()
  const first = await askForCode(auth)
  const second = await askForCode(auth)
  expect(first.username).not.toBe(second.username)
  expect(first.tempPassword).not.toBe(second.tempPassword)
  for (const rule of [/[a-z]/, /[A-Z]/, /\d/, /[^\w\s]/, /^\S{40,256}$/]) expect(first.tempPassword).toMatch(rule)
})

test('sign-up refuses other domains and mistyped roll numbers without asking Cognito', async () => {
  const { auth } = await loadAuth()
  for (const address of ['asha@gmail.com', 'me23b000@smail.iitm.ac.in.evil.com', 'me23b000@x@smail.iitm.ac.in', 'me23b000@']) {
    expect(await auth.startSignUp(address)).toMatchObject({ error: expect.stringContaining('limited to @smail.iitm.ac.in') })
  }
  for (const address of ['me23b42', 'dean', 'me23b000+1@smail.iitm.ac.in', 'a b@smail.iitm.ac.in']) {
    expect(await auth.startSignUp(address)).toMatchObject({ error: expect.stringContaining('isn’t a roll number') })
  }
  expect(await auth.startSignUp(' ')).toMatchObject({ error: 'Enter your roll number.' })
  expect(calls).toHaveLength(0)
})

test('the code confirms this sign-up only, and a new one can be sent', async () => {
  const { auth } = await loadAuth()
  const pending = await askForCode(auth)
  expect(await auth.resendCode(pending)).toEqual({ ok: true })
  answer = () => ok({ Session: 'x'.repeat(20) })
  expect(await auth.confirmCode(pending, ' 123456 ')).toEqual({ ok: true })
  expect(calls.slice(1)).toEqual([
    { action: 'ResendConfirmationCode', body: { ClientId: 'client1', Username: pending.username } },
    { action: 'ConfirmSignUp', body: { ClientId: 'client1', Username: pending.username, ConfirmationCode: '123456' } },
  ])
  // Sending this would take the address away from whoever has it already.
  expect(calls[2].body).not.toHaveProperty('ForceAliasCreation')
})

test('an existing account is only mentioned once the code is right', async () => {
  const { auth } = await loadAuth()
  const pending = await askForCode(auth)
  answer = () => refused('CodeMismatchException')
  expect(await auth.confirmCode(pending, '000000')).toEqual({ ok: false, error: expect.stringContaining('isn’t right') })
  answer = () => refused('AliasExistsException', 'An account with the email already exists.')
  expect(await auth.confirmCode(pending, '123456')).toMatchObject({ ok: false, hasAccount: true })
})

test('a code whose reply was lost still counts when it is sent again', async () => {
  const { auth } = await loadAuth()
  const pending = await askForCode(auth)
  answer = () => new TypeError('network')
  expect(await auth.confirmCode(pending, '123456')).toMatchObject({ error: expect.stringContaining('connection') })
  answer = () => refused('NotAuthorizedException', 'User cannot be confirmed. Current status is CONFIRMED')
  expect(await auth.confirmCode(pending, '123456')).toEqual({ ok: true })
})

test('asking for a new code after a lost reply says the address is already confirmed', async () => {
  const { auth } = await loadAuth()
  const pending = await askForCode(auth)
  answer = () => refused('InvalidParameterException', 'User is already confirmed.')
  expect(await auth.resendCode(pending)).toEqual({ ok: true, confirmed: true })
})

test('the last step saves the name, then swaps the temporary password', async () => {
  const { auth } = await loadAuth()
  const pending = await askForCode(auth)
  calls = []
  answer = (c) => (c.action === 'InitiateAuth' ? tokens('first', 'refresh1') : ok())
  expect(await auth.finishSignUp(pending, ' Asha Rao ', PASSWORD)).toEqual({ ok: true })
  expect(calls).toEqual([
    {
      action: 'InitiateAuth',
      body: {
        ClientId: 'client1',
        AuthFlow: 'USER_PASSWORD_AUTH',
        AuthParameters: { USERNAME: pending.username, PASSWORD: pending.tempPassword },
      },
    },
    {
      action: 'UpdateUserAttributes',
      body: { AccessToken: 'access1', UserAttributes: [{ Name: 'name', Value: 'Asha Rao' }] },
    },
    {
      action: 'ChangePassword',
      body: { AccessToken: 'access1', PreviousPassword: pending.tempPassword, ProposedPassword: PASSWORD },
    },
  ])
  expect(auth.hasLogin()).toBe(false)
})

test('the last step can be tried again after the connection drops', async () => {
  const { auth } = await loadAuth()
  const pending = await askForCode(auth)
  answer = (c) => (c.action === 'ChangePassword' ? new TypeError('network') : tokens('first', 'refresh1'))
  expect(await auth.finishSignUp(pending, 'Asha Rao', PASSWORD)).toMatchObject({
    error: expect.stringContaining('connection'),
  })
  // Cognito had already saved it, so the temporary password no longer works.
  answer = () => refused('NotAuthorizedException', 'Incorrect username or password.')
  expect(await auth.finishSignUp(pending, 'Asha Rao', PASSWORD)).toEqual({ ok: true })
})

test('a weak password or a missing name never reaches Cognito, and its own refusal is explained', async () => {
  const { auth } = await loadAuth()
  const pending = await askForCode(auth)
  calls = []
  for (const password of ['short1', 'onlyletters', 'password12345', 'has a space 1']) {
    expect(await auth.finishSignUp(pending, 'Asha Rao', password)).toMatchObject({ error: expect.stringContaining('rules') })
  }
  expect(await auth.finishSignUp(pending, ' ', PASSWORD)).toMatchObject({ error: 'Enter your full name.' })
  expect(calls).toHaveLength(0)
  answer = (c) => (c.action === 'ChangePassword' ? refused('InvalidPasswordException') : tokens('first'))
  expect(await auth.finishSignUp(pending, 'Asha Rao', PASSWORD)).toMatchObject({ error: expect.stringContaining('rules') })
})

test.each([
  ['LimitExceededException', 'Attempt limit exceeded, please try after some time.', 'Wait an hour'],
  ['TooManyFailedAttemptsException', '', 'Wait an hour'],
  ['LimitExceededException', 'Exceeded daily email limit for the operation or the account.', 'tomorrow'],
  ['CodeDeliveryFailureException', '', 'couldn’t send'],
  ['UserLambdaValidationException', 'PreSignUp failed with error Task timed out after 5.00 seconds', 'isn’t working right now'],
  ['UnexpectedLambdaException', 'PreSignUp invocation failed due to error Unhandled.', 'isn’t working right now'],
])('asking for a code turns %s (%s) into a readable message', async (type, message, shown) => {
  answer = () => refused(type, message)
  const { auth } = await loadAuth()
  expect(await auth.startSignUp(EMAIL)).toEqual({ ok: false, error: expect.stringContaining(shown) })
})

test('every refusal the live sign-up check can give is readable in the form', async () => {
  const check = readFileSync('infra/pre-sign-up.ts', 'utf8')
  const shown: Record<string, string> = {}
  const { auth } = await loadAuth()
  for (const [, text] of check.matchAll(/new Error\('(.+?)'\)/g)) {
    answer = () => refused('UserLambdaValidationException', `PreSignUp failed with error ${text}`)
    const result = await auth.startSignUp(EMAIL)
    if (!result.ok) shown[text] = result.error
  }
  expect(shown).toEqual({
    'Accounts are limited to roll-number @smail.iitm.ac.in addresses.': 'Accounts are limited to @smail.iitm.ac.in addresses.',
    'Too many codes for this address.': 'Too many attempts. Wait an hour and try again.',
    'No sign-ups left today. Try again tomorrow.': 'We’ve opened all the new accounts we can today. Try again tomorrow.',
    'Sign-up is not working right now. Try again in a few minutes.':
      'Sign-in isn’t working right now. Try again in a few minutes.',
  })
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
    results.push(await auth.requestPasswordReset('me23b000'))
  }
  expect(calls[0].body.Username).toBe(EMAIL)
  expect(results).toEqual([{ ok: true }, { ok: true }, { ok: true }])
  answer = () => refused('LimitExceededException')
  expect((await auth.requestPasswordReset(EMAIL)).ok).toBe(false)
})

test('a reset code: a wrong one, an expired one, and a good one', async () => {
  const { auth } = await loadAuth()
  answer = () => refused('CodeMismatchException')
  expect(await auth.resetPassword(EMAIL, '123456', PASSWORD)).toMatchObject({ error: expect.stringContaining('isn’t right') })
  answer = () => refused('ExpiredCodeException')
  expect(await auth.resetPassword(EMAIL, '123456', PASSWORD)).toMatchObject({ error: expect.stringContaining('expired') })
  answer = () => ok()
  expect(await auth.resetPassword('me23b000', ' 123456 ', PASSWORD)).toEqual({ ok: true })
  expect(calls.at(-1)).toEqual({
    action: 'ConfirmForgotPassword',
    body: { ClientId: 'client1', Username: EMAIL, ConfirmationCode: '123456', Password: PASSWORD },
  })
})

test('without Cognito, a roll number is enough in development and nothing works in production', async () => {
  const dev = await loadAuth({ clientId: '' })
  expect((await dev.auth.signIn('dean', '')).ok).toBe(false)
  expect(await dev.auth.signIn('ME23B000', '')).toEqual({ ok: true })
  expect(await dev.auth.restore()).toBe(true)
  expect(dev.session.getToken()).toBe('dev.me23b000')

  const live = await loadAuth({ clientId: '', dev: false })
  expect(live.auth.isDevSignIn).toBe(false)
  expect((await live.auth.signIn('ME23B000', '')).ok).toBe(false)
  expect((await live.auth.startSignUp('ME23B000')).ok).toBe(false)
  expect((await live.auth.requestPasswordReset('ME23B000')).ok).toBe(false)
  expect(await live.auth.restore()).toBe(false)
  expect(live.session.getToken()).toBeNull()
  expect(calls).toHaveLength(0)
})

test('on the live site the page itself says which user pool to ask', async () => {
  document.head.innerHTML = '<meta name="cognito-client-id" content="from-the-page" />'
  answer = () => tokens('one')
  const { auth } = await loadAuth({ clientId: '', dev: false })
  expect(await auth.signIn(EMAIL, PASSWORD)).toEqual({ ok: true })
  expect(calls[0].body.ClientId).toBe('from-the-page')
})

test('a sign-in in another tab ends the sign-up under way in this one', async () => {
  const { auth } = await loadAuth()
  const pending = { email: EMAIL, username: 'u', tempPassword: 'p' }
  auth.signUpUnderWay.save({ pending, step: 'details', sentAt: Date.now() })
  const stop = auth.watchSession(() => {})
  window.dispatchEvent(new StorageEvent('storage', { key: 'ipd.login.v1' }))
  stop()
  expect(auth.signUpUnderWay.read()).toBeNull()
})
