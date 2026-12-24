import * as cognito from '@/lib/cognito'
import { CognitoError, isCognitoConfigured, type Tokens } from '@/lib/cognito'
import { getToken, setToken } from '@/lib/session'

export const INSTITUTE_DOMAIN = 'smail.iitm.ac.in'
const MIN_PASSWORD = 10

/** Any roll number, no password. Vite removes this and its form from a production build. */
export const isDevSignIn = import.meta.env.DEV && !isCognitoConfigured

export type AuthResult = { ok: true } | { ok: false; error: string; needsCode?: boolean }

const fail = (error: string): AuthResult => ({ ok: false, error })

/** Holds the Cognito refresh token, or the dev token when signing in without Cognito. */
const LOGIN_KEY = 'ipd.login.v1'
const REFRESH_EARLY_MS = 5 * 60_000

let expiresAt = 0
let refreshing: Promise<void> | null = null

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
    if (error instanceof CognitoError && /^(NotAuthorized|UserNotFound)/.test(error.code)) endSession()
    else throw new Error(explain(error))
  }
}

/** Makes sure there is a login token that isn't about to expire. False means signed out. */
export async function restore(): Promise<boolean> {
  const saved = localStorage.getItem(LOGIN_KEY)
  if (!saved) return false
  if (isDevSignIn) {
    setToken(saved)
    return true
  }
  if (!isCognitoConfigured) return false
  if (Date.now() > expiresAt - REFRESH_EARLY_MS) {
    refreshing ??= refreshSession(saved).finally(() => (refreshing = null))
    await refreshing
  }
  return getToken() !== null
}

/** Refreshes the token while the site is open, and follows a sign-in or sign-out in another tab. */
export function watchSession(onSignedOut: () => void): () => void {
  const check = async () => {
    if (!hasLogin()) return
    // A failed refresh is tried again on the next check, minutes before the token runs out.
    const signedIn = await restore().catch(() => true)
    if (!signedIn) onSignedOut()
  }
  const onStorage = (e: StorageEvent) => {
    if (e.key === LOGIN_KEY) window.location.reload()
  }
  const timer = setInterval(check, 30_000)
  document.addEventListener('visibilitychange', check)
  window.addEventListener('storage', onStorage)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', check)
    window.removeEventListener('storage', onStorage)
  }
}

export function signOut(): void {
  const saved = localStorage.getItem(LOGIN_KEY)
  endSession()
  // Already signed out here. If this call fails, the token still expires by itself.
  if (saved && isCognitoConfigured) void cognito.revoke(saved).catch(() => undefined)
}

export function emailProblem(email: string): string | null {
  const value = email.trim().toLowerCase()
  if (!value) return 'Enter your institute email.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return "That isn't a valid email address."
  if (!value.endsWith(`@${INSTITUTE_DOMAIN}`)) return `Accounts are limited to @${INSTITUTE_DOMAIN} addresses.`
  return null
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

const WEAK_PASSWORD = "That password doesn't meet the rules."
const passwordOk = (password: string) => passwordChecks(password).every((c) => c.met)

const TOO_MANY = 'Too many attempts. Wait 15 minutes and try again.'
const NO_MATCH = "That email and password don't match."
const WRONG_CODE = "That code isn't right. Use the one in our newest email."

const MESSAGES: Record<string, string> = {
  NotAuthorizedException: NO_MATCH,
  UserNotFoundException: NO_MATCH,
  UserNotConfirmedException: 'Confirm your email first.',
  PasswordResetRequiredException: 'Reset your password to continue.',
  CodeMismatchException: WRONG_CODE,
  ExpiredCodeException: 'That code has expired. Ask for a new one.',
  InvalidPasswordException: WEAK_PASSWORD,
  UserLambdaValidationException: `Accounts are limited to @${INSTITUTE_DOMAIN} addresses.`,
  CodeDeliveryFailureException: "We couldn't send the email. Try again in a few minutes.",
  LimitExceededException: TOO_MANY,
  TooManyRequestsException: TOO_MANY,
  TooManyFailedAttemptsException: TOO_MANY,
  Offline: "Can't reach the sign-in service. Check your connection and try again.",
}

function explain(error: unknown): string {
  if (!(error instanceof CognitoError)) throw error
  if (/attempts exceeded/i.test(error.message)) return TOO_MANY
  return MESSAGES[error.code] ?? "Sign-in isn't working right now. Try again in a few minutes."
}

/** Runs one Cognito action. Codes in `hide` count as success, so a form never says who has an account. */
async function attempt(action: () => Promise<unknown>, hide: string[] = []): Promise<AuthResult> {
  try {
    await action()
    return { ok: true }
  } catch (error) {
    if (error instanceof CognitoError && hide.includes(error.code)) return { ok: true }
    return fail(explain(error))
  }
}

const clean = (email: string) => email.trim().toLowerCase()

/** `id` is an institute email, or a roll number when signing in without Cognito. */
export async function signIn(id: string, password: string): Promise<AuthResult> {
  if (isDevSignIn) {
    const roll = clean(id)
    if (!/^[a-z]{2}\d{2}[a-z]\d{3}$/.test(roll)) return fail('Enter a roll number like ME23B042.')
    localStorage.setItem(LOGIN_KEY, `dev.${roll}`)
    return { ok: true }
  }
  if (!isCognitoConfigured) return fail("Sign-in isn't set up on this copy of the site.")
  try {
    startSession(await cognito.signIn(clean(id), password))
    return { ok: true }
  } catch (error) {
    const needsCode = error instanceof CognitoError && error.code === 'UserNotConfirmedException'
    return { ok: false, error: explain(error), needsCode }
  }
}

/** Creates the account and emails a code. An address that already has one gets the same answer. */
export async function signUp(input: { email: string; password: string; name: string }): Promise<AuthResult> {
  const name = input.name.trim()
  const problem = emailProblem(input.email)
  if (problem) return fail(problem)
  if (name.length < 2) return fail('Enter your full name.')
  if (!passwordOk(input.password)) return fail(WEAK_PASSWORD)
  return attempt(() => cognito.signUp(clean(input.email), input.password, name), ['UsernameExistsException'])
}

export async function confirmSignUp(email: string, code: string): Promise<AuthResult> {
  const result = await attempt(() => cognito.confirmSignUp(clean(email), code.trim()))
  // Cognito answers "not authorized" for an account that is already confirmed.
  return !result.ok && result.error === NO_MATCH ? fail(WRONG_CODE) : result
}

export function resendCode(email: string): Promise<AuthResult> {
  return attempt(() => cognito.resendCode(clean(email)), ['UserNotFoundException', 'InvalidParameterException'])
}

/** Emails a reset code. Says the same thing whether or not the address has an account. */
export async function requestPasswordReset(email: string): Promise<AuthResult> {
  const problem = emailProblem(email)
  if (problem) return fail(problem)
  return attempt(
    () => cognito.forgotPassword(clean(email)),
    ['UserNotFoundException', 'InvalidParameterException', 'NotAuthorizedException'],
  )
}

export async function resetPassword(email: string, code: string, password: string): Promise<AuthResult> {
  if (!passwordOk(password)) return fail(WEAK_PASSWORD)
  const result = await attempt(() => cognito.confirmForgotPassword(clean(email), code.trim(), password))
  return !result.ok && result.error === NO_MATCH ? fail(WRONG_CODE) : result
}
