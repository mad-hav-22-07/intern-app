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
}

export const UNKNOWN_ADDRESS = 'unknown address'

type DbTimer = { running: number; since: number; total?: number; wake: number }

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

/** Called by the code that waits for a sleeping database. Calls that wait side by side count once. */
export function waitedForWake(ms: number) {
  const timer = currentTimer.getStore()
  if (timer) timer.wake = Math.max(timer.wake, ms)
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
    }
    request.log.info(sample, 'request')
    record(sample)
  })
}
