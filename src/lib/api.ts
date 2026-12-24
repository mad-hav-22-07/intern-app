import type { ApiErrorBody } from '@shared/contracts/common'
import { restore } from '@/lib/auth'
import { getToken } from '@/lib/session'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

// The database sleeps when nobody is using it and can take 15 to 30 seconds to wake.
const TIMEOUT_MS = 40_000

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  // Renews an expired login first. If that fails, the server's own answer says what is wrong.
  await restore().catch(() => false)
  const token = getToken()
  const headers: Record<string, string> = {}
  if (token) headers.authorization = `Bearer ${token}`
  if (body !== undefined) headers['content-type'] = 'application/json'

  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    throw new ApiError(0, 'offline', "Can't reach the server. Check your connection and try again.")
  }

  if (res.status === 204) return undefined as T
  const data: unknown = await res.json().catch(() => null)
  if (!res.ok) {
    const error = (data as ApiErrorBody | null)?.error
    throw new ApiError(res.status, error?.code ?? 'unknown', error?.message ?? 'Something broke on our side. Try again.')
  }
  return data as T
}

/** Paths start after `/api`: `api.get<Me>('/me')`. Response types live in `shared/contracts`. */
export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T = void>(path: string, body?: unknown) => request<T>('POST', path, body),
  put: <T = void>(path: string, body?: unknown) => request<T>('PUT', path, body),
  patch: <T = void>(path: string, body?: unknown) => request<T>('PATCH', path, body),
  delete: <T = void>(path: string) => request<T>('DELETE', path),
}
