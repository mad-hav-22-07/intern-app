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
/** For a whole reply that arrives in pieces. The server ends one after 45 seconds at most. */
const STREAM_TIMEOUT_MS = 50_000

async function sha256(text: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function send(method: string, path: string, body: unknown, signal: AbortSignal): Promise<Response> {
  // Renews an expired login first. If that fails, the server's own answer says what is wrong.
  await restore().catch(() => false)
  const token = getToken()
  const headers: Record<string, string> = {}
  // For CloudFront, once it is in front of the live site: its signature will take the place of `authorization`,
  // and Lambda will refuse a change whose body doesn't match this hash.
  if (token) headers['x-login'] = `Bearer ${token}`
  const payload = body === undefined ? undefined : JSON.stringify(body)
  if (payload !== undefined) headers['content-type'] = 'application/json'
  if (method !== 'GET') headers['x-amz-content-sha256'] = await sha256(payload ?? '')

  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      body: payload,
      signal,
    })
  } catch {
    throw new ApiError(0, 'offline', 'Can’t reach the server. Check your connection and try again.')
  }

  if (res.ok) return res
  const error = ((await res.json().catch(() => null)) as ApiErrorBody | null)?.error
  throw new ApiError(res.status, error?.code ?? 'unknown', error?.message ?? 'Something broke on our side. Try again.')
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await send(method, path, body, AbortSignal.timeout(TIMEOUT_MS))
  if (res.status === 204) return undefined as T
  return (await res.json().catch(() => null)) as T
}

/** Gives each line of a reply as soon as it has arrived. */
async function* stream<T>(path: string, body: unknown, stop: AbortSignal): AsyncGenerator<T> {
  const res = await send('POST', path, body, AbortSignal.any([stop, AbortSignal.timeout(STREAM_TIMEOUT_MS)]))
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader()
  let rest = ''
  for (;;) {
    const { done, value } = await reader.read().catch(() => {
      throw new ApiError(0, 'offline', 'The connection dropped before the reply was finished. Send your question again.')
    })
    if (done) return
    const lines = (rest + value).split('\n')
    rest = lines.pop()!
    for (const line of lines) yield JSON.parse(line) as T
  }
}

/** Paths start after `/api`: `api.get<Me>('/me')`. Response types live in `shared/contracts`. */
export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T = void>(path: string, body?: unknown) => request<T>('POST', path, body),
  put: <T = void>(path: string, body?: unknown) => request<T>('PUT', path, body),
  patch: <T = void>(path: string, body?: unknown) => request<T>('PATCH', path, body),
  delete: <T = void>(path: string) => request<T>('DELETE', path),
  /** For a reply that comes as one JSON value on each line. */
  stream,
}
