/**
 * Authentication client backed by the Python FastAPI service (`b_end/`).
 *
 * Supports two login types:
 *   1. Students: registered in Neon PostgreSQL (`@smail.iitm.ac.in` + bcrypt password).
 *   2. Admin: hardcoded `admin` / `admin123` login verified by the backend.
 *
 * Client-side email and password checks give immediate form feedback; the FastAPI
 * backend enforces every rule before touching PostgreSQL or issuing a JWT.
 */

export const INSTITUTE_DOMAIN = 'smail.iitm.ac.in'
export const MIN_PASSWORD = 10
export const isAuthEnabled = true

const TOKEN_KEY = 'ipd.auth.token.v1'
export const API_BASE = ((import.meta.env.VITE_API_URL as string | undefined) || '').replace(/\/+$/, '')

export type UserRole = 'student' | 'admin'

export type AuthUser = {
  id: string
  role: UserRole
  email: string
  name: string
  rollNo: string
  isAdmin: boolean
  branch?: string
  year?: string
  cgpa?: string
  targetRoles?: string[]
}

export type AuthResult = { ok: true; user: AuthUser } | { ok: false; error: string }

type Listener = (user: AuthUser | null) => void
const listeners = new Set<Listener>()

function notify(user: AuthUser | null): void {
  for (const fn of listeners) fn(user)
}

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

/** `me23b042@smail.iitm.ac.in` -> `ME23B042`. */
export function rollFromEmail(email: string): string {
  return email.trim().split('@')[0].toUpperCase()
}

export function emailProblem(email: string): string | null {
  const value = email.trim().toLowerCase()
  if (!value) return 'Enter your institute email.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'That is not a valid email address.'
  if (!value.endsWith(`@${INSTITUTE_DOMAIN}`)) {
    return `Accounts are limited to @${INSTITUTE_DOMAIN} addresses.`
  }
  return null
}

/**
 * Every rule a student password must satisfy, and whether it currently does.
 */
export function passwordChecks(password: string): { label: string; met: boolean }[] {
  return [
    { label: `At least ${MIN_PASSWORD} characters`, met: password.length >= MIN_PASSWORD },
    { label: 'A letter and a number', met: /[a-zA-Z]/.test(password) && /\d/.test(password) },
    { label: 'Not one of the obvious ones', met: !isCommonPassword(password) },
  ]
}

export function passwordOk(password: string): boolean {
  return passwordChecks(password).every((c) => c.met)
}

function isCommonPassword(password: string): boolean {
  const value = password.toLowerCase()
  const banned = [
    'password',
    'iitmadras',
    'iitm2026',
    '1234567890',
    'qwertyuiop',
    'admin12345',
    'letmein123',
  ]
  return banned.some((b) => value.includes(b))
}

async function parseError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { detail?: unknown; error?: unknown }
    if (typeof data.detail === 'string') return data.detail
    if (typeof data.error === 'string') return data.error
  } catch {
    // Non-JSON error response.
  }
  if (res.status >= 500) return 'Backend error. Check the FastAPI server logs and DATABASE_URL.'
  return `Request failed (${res.status}).`
}

async function postAuth(path: string, body: Record<string, unknown>): Promise<AuthResult> {
  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    return {
      ok: false,
      error: 'Could not reach the backend server. Start FastAPI with `npm run dev:api`.',
    }
  }

  if (!res.ok) {
    return { ok: false, error: await parseError(res) }
  }

  const data = (await res.json()) as { token: string; user: AuthUser }
  setToken(data.token)
  notify(data.user)
  return { ok: true, user: data.user }
}

export async function signUpStudent(input: {
  email: string
  password: string
  name: string
}): Promise<AuthResult> {
  const email = input.email.trim().toLowerCase()
  const problem = emailProblem(email)
  if (problem) return { ok: false, error: problem }
  if (!passwordOk(input.password)) {
    return { ok: false, error: 'That password does not meet the rules below.' }
  }
  if (input.name.trim().length < 2) return { ok: false, error: 'Enter your full name.' }

  return postAuth('/api/auth/student/signup', {
    name: input.name.trim(),
    email,
    password: input.password,
  })
}

export async function signInStudent(email: string, password: string): Promise<AuthResult> {
  const cleanEmail = email.trim().toLowerCase()
  const problem = emailProblem(cleanEmail)
  if (problem) return { ok: false, error: problem }
  if (!password) return { ok: false, error: 'Enter your password.' }

  return postAuth('/api/auth/student/login', {
    email: cleanEmail,
    password,
  })
}

export async function signInAdmin(username: string, password: string): Promise<AuthResult> {
  const cleanUser = username.trim()
  if (!cleanUser) return { ok: false, error: 'Enter the admin username.' }
  if (!password) return { ok: false, error: 'Enter the admin password.' }

  return postAuth('/api/auth/admin/login', {
    username: cleanUser,
    password,
  })
}

export async function requestPasswordReset(_email: string): Promise<{ ok: true } | { ok: false; error: string }> {
  return {
    ok: false,
    error: 'Password reset emails are not enabled yet. Contact an admin if you are locked out.',
  }
}

export async function updatePassword(_password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  return {
    ok: false,
    error: 'Password reset via email link is not enabled.',
  }
}

export async function signOut(): Promise<void> {
  setToken(null)
  notify(null)
}

export async function currentUser(): Promise<AuthUser | null> {
  const token = getAuthToken()
  if (!token) return null

  try {
    const res = await fetch(`${API_BASE}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!res.ok) {
      if (res.status === 401) setToken(null)
      return null
    }
    return (await res.json()) as AuthUser
  } catch {
    return null
  }
}

export function onAuthChange(handler: Listener): () => void {
  listeners.add(handler)
  const onStorage = (e: StorageEvent) => {
    if (e.key === TOKEN_KEY) void currentUser().then(handler)
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(handler)
    window.removeEventListener('storage', onStorage)
  }
}
