import { AsyncLocalStorage } from 'node:async_hooks'
import type { FastifyInstance } from 'fastify'

/** One finished request. It goes to the log, so never add the address, the body or who asked. */
export type RequestSample = {
  route: string
  status: number
  ms: number
  /** Left out when the request didn't use the database. */
  dbMs?: number
  /** Goes with `dbMs`: how long the request waited for the database to wake. 0 when it was awake. */
  wakeMs?: number
  /** Only there when the database didn't wake in time. */
  wakeFailed?: true
  /** Only there when the answer was that the database is waking, before anything else was done. */
  waking?: true
}

export const UNKNOWN_ADDRESS = 'unknown address'

type DbTimer = { running: number; since: number; total?: number; reached?: true; wake: number; wakeFailed?: true; waking?: true }

declare module 'fastify' {
  interface FastifyRequest {
    dbTimer: DbTimer
  }
}

const currentTimer = new AsyncLocalStorage<DbTimer>()

/** Adds a database call to the time its request spent waiting. Calls that overlap count once. */
export async function timeDatabase<T>(call: () => Promise<T>): Promise<T> {
  const timer = currentTimer.getStore()
  if (!timer) return call()
  if (timer.running++ === 0) timer.since = performance.now()
  try {
    return await call()
  } finally {
    if (--timer.running === 0) timer.total = (timer.total ?? 0) + performance.now() - timer.since
  }
}

/** Called once the database has taken a statement, whatever came of it. */
export function reachedDatabase() {
  const timer = currentTimer.getStore()
  if (timer) timer.reached = true
}

/**
 * Whether this request can be refused because of the wake, and marks it as that. Not once a statement got through,
 * since the request may have saved something then. A script has no request, so it always waits.
 */
export function turnedBackByWake(ms: number): boolean {
  const timer = currentTimer.getStore()
  if (!timer || timer.reached) return false
  timer.waking = true
  timer.wake = Math.max(1, ms)
  return true
}

/** Called by the code that waits for a sleeping database. Calls that wait side by side count once. */
export function waitedForWake(ms: number) {
  const timer = currentTimer.getStore()
  if (timer) timer.wake = Math.max(timer.wake, ms)
}

/** Called by the same code when it stops waiting. */
export function gaveUpOnWake() {
  const timer = currentTimer.getStore()
  if (timer) timer.wakeFailed = true
}

/** Logs one line per request, and passes the same numbers to `record`. */
export function measureRequests(app: FastifyInstance, record: (sample: RequestSample) => void) {
  app.decorateRequest('dbTimer', null as unknown as DbTimer)
  app.addHook('onRequest', (request, _reply, done) => {
    request.dbTimer = { running: 0, since: 0, wake: 0 }
    currentTimer.run(request.dbTimer, done)
  })
  app.addHook('onResponse', async (request, reply) => {
    const sample: RequestSample = {
      route: `${request.method} ${request.routeOptions.url ?? UNKNOWN_ADDRESS}`,
      status: reply.statusCode,
      ms: Math.round(reply.elapsedTime),
    }
    if (request.dbTimer.total !== undefined) {
      sample.dbMs = Math.round(request.dbTimer.total)
      sample.wakeMs = Math.round(request.dbTimer.wake)
      if (request.dbTimer.wakeFailed) sample.wakeFailed = true
      if (request.dbTimer.waking) sample.waking = true
    }
    request.log.info(sample, 'request')
    record(sample)
  })
}
