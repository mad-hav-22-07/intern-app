/**
 * Client helpers for persistent student profile updates and mock exam history.
 */
import { API_BASE, getAuthToken, type AuthUser } from '@/lib/auth'
import type { Profile } from '@/data/user'

export type ExamSubmission = {
  id: string
  examId: string
  examTitle: string
  examKind: 'mcq' | 'coding'
  roleId: string
  difficulty: string
  mode: 'solo' | 'vs'
  score: number
  total: number
  pct: number
  durationSeconds: number
  flags: number
  details: Record<string, unknown>
  createdAt: string
}

export type SubmitExamInput = {
  examId: string
  examTitle: string
  examKind: 'mcq' | 'coding'
  roleId: string
  difficulty: string
  mode?: 'solo' | 'vs'
  score: number
  total: number
  pct: number
  durationSeconds: number
  flags?: number
  details?: Record<string, unknown>
}

async function readError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { detail?: unknown; error?: unknown }
    if (typeof data.detail === 'string') return data.detail
    if (typeof data.error === 'string') return data.error
  } catch {
    // Non-JSON response.
  }
  return `Request failed (${res.status}).`
}

function authHeaders(): HeadersInit {
  const token = getAuthToken()
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
}

export async function updateProfile(
  patch: Partial<Pick<Profile, 'name' | 'rollNo' | 'branch' | 'year' | 'cgpa' | 'targetRoles'>>,
): Promise<{ ok: true; user: AuthUser } | { ok: false; error: string }> {
  let res: Response
  try {
    res = await fetch(`${API_BASE}/api/profile`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify(patch),
    })
  } catch {
    return { ok: false, error: 'Could not reach the backend server.' }
  }

  if (!res.ok) {
    return { ok: false, error: await readError(res) }
  }

  const user = (await res.json()) as AuthUser
  return { ok: true, user }
}

export async function submitExam(
  input: SubmitExamInput,
): Promise<{ ok: true; item: ExamSubmission } | { ok: false; error: string }> {
  let res: Response
  try {
    res = await fetch(`${API_BASE}/api/exams/submit`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        ...input,
        mode: input.mode ?? 'solo',
        flags: input.flags ?? 0,
        details: input.details ?? {},
      }),
    })
  } catch {
    return { ok: false, error: 'Could not reach the backend server.' }
  }

  if (!res.ok) {
    return { ok: false, error: await readError(res) }
  }

  const item = (await res.json()) as ExamSubmission
  return { ok: true, item }
}

export async function listExamHistory(): Promise<ExamSubmission[]> {
  const res = await fetch(`${API_BASE}/api/exams/history`, {
    headers: authHeaders(),
  })
  if (!res.ok) {
    throw new Error(await readError(res))
  }
  const data = (await res.json()) as { items: ExamSubmission[] }
  return data.items
}
