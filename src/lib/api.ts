import type { ApiErrorBody } from '@shared/contracts/common'
import { DATABASE_WAKING } from '@shared/contracts/waking'
import { restore } from '@/lib/auth'
import { getToken, untilSignOut } from '@/lib/session'
import { startWaiting } from '@/lib/waiting'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

/** For one try. Longer than the server ever works on anything but a streamed reply. */
const TIMEOUT_MS = 40_000
/** For a whole reply that arrives in pieces. The server ends one after 45 seconds at most. */
const STREAM_TIMEOUT_MS = 50_000

/** How often a request that Lambda had no room for is sent again. */
const TRIES_AGAIN = 3
/** Waking takes 15 to 30 seconds, and longer after a day or more of sleep. */
const WAKING_MS = 60_000
/** Random, so that many students who were refused together don't come back together. */
const between = (from: number, to: number) => from + Math.random() * (to - from)

async function sha256(text: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function sendOnce(method: string, path: string, payload: string | undefined, signal: AbortSignal): Promise<Response> {
  // Renews an expired login first. If that fails, the server's own answer says what is wrong.
  await restore().catch(() => false)
  const token = getToken()
  const headers: Record<string, string> = {}
  // For CloudFront, once it is in front of the live site: its signature will take the place of `authorization`,
  // and Lambda will refuse a change whose body doesn't match this hash.
  if (token) headers['x-login'] = `Bearer ${token}`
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
  const text = await res.text().catch(() => null)
  const { error, lambda } = bodyOf(text)
  // Every refusal of ours has an `error`. Without one, Lambda refused it before our code ran, or API Gateway did in front
  // of it. When Lambda has no room, API Gateway answers a 5xx with Lambda's own status in `lambda`. It does so too when our
  // code broke off, perhaps after saving, so then only a request that changes nothing may go again.
  const refused = res.status === 429 || (lambda !== undefined && (lambda === '429' || method === 'GET'))
  if (refused && text !== null && !error) {
    throw new ApiError(429, SITE_BUSY, 'Too many students are using the site right now. Wait a minute and try again.')
  }
  throw new ApiError(res.status, error?.code ?? 'unknown', error?.message ?? 'Something broke on our side. Try again.')
}

/** `lambda` is only in the answers that `infra/app-stack.ts` has API Gateway give by itself. */
function bodyOf(text: string | null): Partial<ApiErrorBody> & { lambda?: string } {
  try {
    return JSON.parse(text ?? '') ?? {}
  } catch {
    return {}
  }
}

const SITE_BUSY = 'site_busy'

/** Ends with the first of them. `AbortSignal.any` does the same, but Safari has it only since 17.4. */
function firstOf(signals: AbortSignal[]): AbortSignal {
  const first = new AbortController()
  for (const signal of signals) {
    if (signal.aborted) first.abort(signal.reason)
    else signal.addEventListener('abort', () => first.abort(signal.reason), { signal: first.signal })
  }
  return first.signal
}

/** Resolves after a while, or rejects as soon as one of `stops` says that nobody needs the answer any more. */
const pause = (ms: number, stops: AbortSignal[]) =>
  new Promise<void>((resolve, reject) => {
    const over = new AbortController()
    const giveUp = () => {
      over.abort()
      clearTimeout(timer)
      reject(new ApiError(0, 'stopped', 'This was stopped before it reached the server.'))
    }
    const timer = setTimeout(() => {
      over.abort()
      resolve()
    }, ms)
    for (const stop of stops) {
      if (stop.aborted) giveUp()
      else stop.addEventListener('abort', giveUp, { signal: over.signal })
    }
  })

/**
 * Sends a request again only after the two refusals that come before anything was read or saved, so it is safe for
 * a save too. After any other failure the server may have saved it. `stop` ends the asking, and `cutOff` also a try
 * that is on its way.
 */
async function send(
  method: string,
  path: string,
  body: unknown,
  limitMs: number,
  stop: AbortSignal | undefined,
  cutOff: AbortSignal | undefined,
  quiet = false,
): Promise<Response> {
  const payload = body === undefined ? undefined : JSON.stringify(body)
  const stops = [untilSignOut(), ...(stop ? [stop] : [])]
  let waiting: ReturnType<typeof startWaiting> | undefined
  let refusals = 0
  let wakingSince: number | undefined
  try {
    for (;;) {
      try {
        const signals = [AbortSignal.timeout(limitMs), ...(cutOff ? [cutOff] : [])]
        return await sendOnce(method, path, payload, firstOf(signals))
      } catch (error) {
        const { code } = error as ApiError
        let wait: number
        if (code === SITE_BUSY && refusals < TRIES_AGAIN) {
          refusals++
          wait = between(500, 3000) * refusals
        } else if (code === DATABASE_WAKING) {
          wakingSince ??= Date.now()
          wait = between(2000, 4000)
          if (Date.now() + wait > wakingSince + WAKING_MS) throw error
          // It got through, so what comes next is a new crowd.
          refusals = 0
        } else throw error
        const why = code === SITE_BUSY ? 'busy' : 'waking'
        if (waiting) waiting.now(why)
        else if (!quiet) waiting = startWaiting(why)
        await pause(wait, stops)
      }
    }
  } finally {
    waiting?.end()
  }
}

let saves = 0
/**
 * True while a save waits for its turn or its answer, or a reply from Claude is arriving, also after the student has
 * left the page that sent it.
 */
export const isSaving = () => saves > 0

async function request<T>(method: string, path: string, body?: unknown, stop?: AbortSignal, quiet?: boolean): Promise<T> {
  const isSave = method !== 'GET'
  if (isSave) saves++
  try {
    // A save that is on its way may arrive all the same, so it is left to finish.
    const res = await send(method, path, body, TIMEOUT_MS, stop, isSave ? undefined : stop, quiet)
    if (res.status === 204) return undefined as T
    return (await res.json().catch(() => null)) as T
  } finally {
    if (isSave) saves--
  }
}

/** Gives each line of a reply as soon as it has arrived. */
async function* stream<T>(path: string, body: unknown, stop: AbortSignal): AsyncGenerator<T> {
  saves++
  try {
    // Once the reply has begun, nothing sends the question again.
    const res = await send('POST', path, body, STREAM_TIMEOUT_MS, stop, stop)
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
  } finally {
    saves--
  }
}

/** Paths start after `/api`: `api.get<Me>('/me')`. Response types live in `shared/contracts`. */
export const api = {
  /**
   * `stop` is for when the student has left the page that needs it. `quiet` is for a check they didn't ask for: it
   * waits its turn like the others, but the page doesn't mention it.
   */
  get: <T>(path: string, stop?: AbortSignal, quiet?: boolean) => request<T>('GET', path, undefined, stop, quiet),
  post: <T = void>(path: string, body?: unknown, stop?: AbortSignal) => request<T>('POST', path, body, stop),
  put: <T = void>(path: string, body?: unknown) => request<T>('PUT', path, body),
  patch: <T = void>(path: string, body?: unknown) => request<T>('PATCH', path, body),
  delete: <T = void>(path: string) => request<T>('DELETE', path),
  /** For a reply that comes as one JSON value on each line. */
  stream,
}
