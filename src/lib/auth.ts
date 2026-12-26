import * as cognito from '@/lib/cognito'
import { CognitoError, isCognitoConfigured, isDevSignIn, type CodeSent, type Tokens } from '@/lib/cognito'
import { getToken, setToken } from '@/lib/session'

export { isDevSignIn }

export const INSTITUTE_DOMAIN = 'smail.iitm.ac.in'
const MIN_PASSWORD = 10

type Failed = { ok: false; error: string }
export type AuthResult = { ok: true } | Failed
/** `devCode` is only there on a laptop, where no email is sent. */
export type CodeResult = { ok: true; devCode?: string } | Failed

const fail = (error: string): Failed => ({ ok: false, error })

/** Holds the Cognito refresh token, or `dev.<roll>` after signing in on a laptop without a password. */
const LOGIN_KEY = 'ipd.login.v1'
const REFRESH_EARLY_MS = 5 * 60_000
const canSignIn = isCognitoConfigured || isDevSignIn

let expiresAt = 0
let refreshing: Promise<void> | null = null
/** Run when Cognito refuses the saved login, whichever part of the site happened to ask first. */
let onRefused = () => {}

export const hasLogin = () => localStorage.getItem(LOGIN_KEY) !== null

/** Taken from the token's own two timestamps, so a wrong laptop clock doesn't matter. */
function lifetimeMs(idToken: string): number {
  const payload = idToken.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')
  const { exp, iat } = JSON.parse(atob(payload)) as { exp: number; iat: number }
  return (exp - iat) * 1000
}

function startSession(tokens: Tokens) {
  if (tokens.RefreshToken) localStorage.setItem(LOGIN_KEY, tokens.RefreshToken)
  setToken(tokens.IdToken)
  expiresAt = Date.now() + lifetimeMs(tokens.IdToken)
}

function endSession() {
  localStorage.removeItem(LOGIN_KEY)
  setToken(null)
  expiresAt = 0
}

async function refreshSession(saved: string) {
  try {
    const tokens = await cognito.refresh(saved)
    // The student may have signed out while this was on its way.
    if (localStorage.getItem(LOGIN_KEY) === saved) startSession(tokens)
  } catch (error) {
    if (error instanceof CognitoError && /^(NotAuthorized|UserNotFound)/.test(error.code)) {
      endSession()
      onRefused()
    } else throw new Error(explain(error))
  }
}

/** Makes sure there is a login token that isn't about to expire. False means signed out. */
export async function restore(): Promise<boolean> {
  const saved = localStorage.getItem(LOGIN_KEY)
  if (!saved) return false
  if (isDevSignIn && saved.startsWith('dev.')) {
    setToken(saved)
    return true
  }
  if (!canSignIn) return false
  if (Date.now() > expiresAt - REFRESH_EARLY_MS) {
    refreshing ??= refreshSession(saved).finally(() => (refreshing = null))
    await refreshing
  }
  return getToken() !== null
}

/** Refreshes the token while the site is open, and follows a sign-in or sign-out in another tab. */
export function watchSession(onSignedOut: () => void): () => void {
  onRefused = onSignedOut
  // A failed refresh is tried again on the next check, minutes before the token runs out.
  const check = () => void restore().catch(() => undefined)
  const onStorage = (e: StorageEvent) => {
    if (e.key !== LOGIN_KEY) return
    signUpUnderWay.forget()
    window.location.reload()
  }
  const timer = setInterval(check, 30_000)
  document.addEventListener('visibilitychange', check)
  window.addEventListener('storage', onStorage)
  return () => {
    onRefused = () => {}
    clearInterval(timer)
    document.removeEventListener('visibilitychange', check)
    window.removeEventListener('storage', onStorage)
  }
}

export function signOut(): void {
  const saved = localStorage.getItem(LOGIN_KEY)
  endSession()
  signUpUnderWay.forget()
  if (!saved || !canSignIn || (isDevSignIn && saved.startsWith('dev.'))) return
  // Already signed out here. If this call fails, the token still expires by itself.
  void cognito.revoke(saved).catch(() => undefined)
}

const WRONG_DOMAIN = `Accounts are limited to @${INSTITUTE_DOMAIN} addresses.`
const ROLL_NUMBER = /^[a-z]{2}\d{2}[a-z]\d{3}$/

/** Students type a roll number. The rest of the address is always the same. */
export function toEmail(typed: string): string {
  const value = typed.trim().toLowerCase()
  return !value || value.includes('@') ? value : `${value}@${INSTITUTE_DOMAIN}`
}

function addressProblem(typed: string): string | null {
  const value = typed.trim().toLowerCase()
  if (!value) return 'Enter your roll number.'
  const [local, ...domain] = value.split('@')
  if (domain.length && domain.join('@') !== INSTITUTE_DOMAIN) {
    return WRONG_DOMAIN
  }
  // Mail to `me23b000+1@` arrives too, so only the plain roll number counts.
  return ROLL_NUMBER.test(local) ? null : 'That isn’t a roll number. They look like ME23B000.'
}

const COMMON_PASSWORDS = ['password', 'iitmadras', 'iitm2026', '1234567890', 'qwertyuiop', 'admin12345', 'letmein123']

/** A list, so the form can show which rules are met while the student types. */
export function passwordChecks(password: string): { label: string; met: boolean }[] {
  return [
    { label: `At least ${MIN_PASSWORD} characters, no spaces`, met: password.length >= MIN_PASSWORD && !/\s/.test(password) },
    { label: 'A letter and a number', met: /[a-zA-Z]/.test(password) && /\d/.test(password) },
    { label: 'Not a common password', met: !COMMON_PASSWORDS.some((p) => password.toLowerCase().includes(p)) },
  ]
}

const WEAK_PASSWORD = 'That password doesn’t meet the rules.'
const passwordOk = (password: string) => passwordChecks(password).every((c) => c.met)

const TOO_MANY = 'Too many attempts. Wait 15 minutes and try again.'
// Cognito counts codes by the hour: 15 tries and 5 resends for a sign-up, 5 to 20 for a reset.
const TOO_MANY_CODES = 'Too many attempts. Wait an hour and try again.'
const SIGN_UPS_FULL = 'We’ve opened all the new accounts we can today. Try again tomorrow.'
const NOT_SET_UP = 'Sign-in isn’t set up on this copy of the site.'
const NO_MATCH = 'That email and password don’t match.'
const WRONG_CODE = 'That code isn’t right. Use the one in our newest email.'

const MESSAGES: Record<string, string> = {
  NotAuthorizedException: NO_MATCH,
  UserNotFoundException: NO_MATCH,
  PasswordResetRequiredException: 'Reset your password to continue.',
  CodeMismatchException: WRONG_CODE,
  ExpiredCodeException: 'That code has expired. Ask for a new one.',
  InvalidPasswordException: WEAK_PASSWORD,
  CodeDeliveryFailureException: 'We couldn’t send the email. Try again in a few minutes.',
  LimitExceededException: TOO_MANY_CODES,
  TooManyFailedAttemptsException: TOO_MANY_CODES,
  TooManyRequestsException: TOO_MANY,
  Offline: 'Can’t reach the sign-in service. Check your connection and try again.',
}

function explain(error: unknown): string {
  if (!(error instanceof CognitoError)) throw error
  if (/password attempts exceeded/i.test(error.message)) return TOO_MANY
  // Refusals from `infra/pre-sign-up.ts`. Cognito puts "PreSignUp failed with error" in front of their text.
  if (error.code === 'UserLambdaValidationException') {
    if (/limited to/i.test(error.message)) return WRONG_DOMAIN
    if (/too many codes/i.test(error.message)) return TOO_MANY_CODES
    if (/tomorrow/i.test(error.message)) return SIGN_UPS_FULL
  }
  if (/daily email limit/i.test(error.message)) return 'We’ve sent all the emails we can today. Try again tomorrow.'
  return MESSAGES[error.code] ?? 'Sign-in isn’t working right now. Try again in a few minutes.'
}

async function attempt(action: () => Promise<unknown>): Promise<AuthResult> {
  try {
    await action()
    return { ok: true }
  } catch (error) {
    return fail(explain(error))
  }
}

const devCode = (reply: CodeSent) => (isDevSignIn ? { devCode: reply.DevCode } : {})

const isRefusal = (error: unknown, ...codes: string[]) => error instanceof CognitoError && codes.includes(error.code)

/** `id` is a roll number or an institute email. */
export async function signIn(id: string, password: string): Promise<AuthResult> {
  if (isDevSignIn && !password) {
    const roll = id.trim().toLowerCase()
    if (!ROLL_NUMBER.test(roll)) return fail('Enter a roll number like ME23B000.')
    localStorage.setItem(LOGIN_KEY, `dev.${roll}`)
    return { ok: true }
  }
  if (!canSignIn) return fail(NOT_SET_UP)
  return attempt(async () => startSession(await cognito.signIn(toEmail(id), password)))
}

/**
 * A sign-up between asking for the code and choosing a password. Cognito wants a username and password
 * up front, so both are random and only this tab knows them. A sign-up someone else starts for the
 * same address is a different account, which this code can't confirm.
 */
export type PendingSignUp = { email: string; username: string; tempPassword: string }

const HOUR_MS = 3_600_000

/**
 * What a sent code was asked for, until it stops working. Reading it in the mail app can make a phone drop the page.
 * It stays in this tab and never holds the code or a password the student chose.
 */
const underWay = <T extends { sentAt: number }>(key: string, lastsMs: number) => ({
  read(): T | null {
    const saved: T | null = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    return saved && Date.now() - saved.sentAt < lastsMs ? saved : null
  },
  save: (value: T) => sessionStorage.setItem(key, JSON.stringify(value)),
  forget: () => sessionStorage.removeItem(key),
})
export const signUpUnderWay = underWay<{ pending: PendingSignUp; step: 'code' | 'details'; sentAt: number }>('ipd.signup', 24 * HOUR_MS)
export const resetUnderWay = underWay<{ address: string; sentAt: number }>('ipd.reset', HOUR_MS)

/** Emails a code. Every address gets one, so the reply never says who has an account. */
export async function startSignUp(
  address: string,
): Promise<{ ok: true; pending: PendingSignUp; devCode?: string } | Failed> {
  const problem = addressProblem(address)
  if (problem) return fail(problem)
  if (!canSignIn) return fail(NOT_SET_UP)
  const pending = {
    email: toEmail(address),
    username: crypto.randomUUID(),
    // The start meets any password policy the pool may have.
    tempPassword: `Aa1!${crypto.randomUUID()}${crypto.randomUUID()}`,
  }
  try {
    const reply = await cognito.signUp(pending.username, pending.tempPassword, pending.email)
    return { ok: true, pending, ...devCode(reply) }
  } catch (error) {
    return fail(explain(error))
  }
}

/** `confirmed` means an earlier code was accepted and only the reply was lost, so no new one is needed. */
export async function resendCode({ username }: PendingSignUp): Promise<CodeResult & { confirmed?: boolean }> {
  try {
    return { ok: true, ...devCode(await cognito.resendCode(username)) }
  } catch (error) {
    if (isRefusal(error, 'InvalidParameterException') && /already confirmed/i.test((error as CognitoError).message)) {
      return { ok: true, confirmed: true }
    }
    return fail(explain(error))
  }
}

/** `hasAccount` means the code was right, but the address already belongs to a finished account. */
export async function confirmCode(
  { username }: PendingSignUp,
  code: string,
): Promise<{ ok: true } | (Failed & { hasAccount?: boolean })> {
  try {
    await cognito.confirmSignUp(username, code.trim())
    return { ok: true }
  } catch (error) {
    if (isRefusal(error, 'AliasExistsException')) {
      return { ok: false, hasAccount: true, error: 'You already have an account with this address.' }
    }
    if (isRefusal(error, 'NotAuthorizedException', 'UserNotFoundException')) {
      // An earlier try got through and only the reply was lost.
      const confirmed = /status is confirmed/i.test((error as CognitoError).message)
      return confirmed ? { ok: true } : fail(WRONG_CODE)
    }
    return fail(explain(error))
  }
}

/** Saves the name and replaces the temporary password. The student can then sign in as usual. */
export async function finishSignUp(pending: PendingSignUp, name: string, password: string): Promise<AuthResult> {
  const fullName = name.trim()
  if (fullName.length < 2) return fail('Enter your full name.')
  if (!passwordOk(password)) return fail(WEAK_PASSWORD)
  try {
    const { AccessToken } = await cognito.signIn(pending.username, pending.tempPassword)
    await cognito.setName(AccessToken, fullName)
    await cognito.changePassword(AccessToken, pending.tempPassword, password)
    return { ok: true }
  } catch (error) {
    // The temporary password stops working once theirs is saved, so an earlier try got through.
    if (isRefusal(error, 'NotAuthorizedException')) return { ok: true }
    return fail(explain(error))
  }
}

/** Emails a reset code. Says the same thing whether or not the address has an account. */
export async function requestPasswordReset(address: string): Promise<CodeResult> {
  const problem = addressProblem(address)
  if (problem) return fail(problem)
  if (!canSignIn) return fail(NOT_SET_UP)
  try {
    return { ok: true, ...devCode(await cognito.forgotPassword(toEmail(address))) }
  } catch (error) {
    if (isRefusal(error, 'UserNotFoundException', 'InvalidParameterException', 'NotAuthorizedException')) return { ok: true }
    return fail(explain(error))
  }
}

export async function resetPassword(address: string, code: string, password: string): Promise<AuthResult> {
  if (!passwordOk(password)) return fail(WEAK_PASSWORD)
  try {
    await cognito.confirmForgotPassword(toEmail(address), code.trim(), password)
    return { ok: true }
  } catch (error) {
    return fail(isRefusal(error, 'NotAuthorizedException', 'UserNotFoundException') ? WRONG_CODE : explain(error))
  }
}
