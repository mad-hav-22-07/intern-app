import type { Delay, ServerRange, ServerStats } from '@shared/contracts/admin'
import type { RequestSample } from '../../traffic'

export type ServerNumbers = {
  record: (sample: RequestSample) => void
  read: (range: ServerRange) => Promise<ServerStats>
}

export const RANGE_SECONDS: Record<ServerRange, number> = { hour: 3600, day: 86_400, week: 604_800 }

/** Left out of the numbers. It is slow on AWS, so looking at a quiet server would make it seem slow. */
export const OWN_ROUTE = 'GET /api/admin/server'

type Route = NonNullable<ServerStats['routes']>[number]

/** The eight slowest, and every route that failed. */
export const worthALook = (routes: Route[]) =>
  routes.sort((a, b) => b.slowest - a.slowest).filter((r, i) => i < 8 || r.errors > 0)

const KEPT = 10_000

function delay(times: number[]): Delay | null {
  if (!times.length) return null
  const sorted = times.toSorted((a, b) => a - b)
  const at = (share: number) => sorted[Math.ceil(share * sorted.length) - 1]
  return { median: at(0.5), slowest: at(0.95) }
}

const failures = (samples: RequestSample[]) => samples.filter((s) => s.status >= 500).length

/** For one server that stays up, such as a laptop. Lambda runs many short-lived copies. */
export function inMemory(): ServerNumbers {
  const startedAt = Date.now()
  const kept: (RequestSample & { at: number })[] = []

  return {
    record(sample) {
      if (sample.route === OWN_ROUTE) return
      kept.push({ ...sample, at: Date.now() })
      if (kept.length > KEPT) kept.shift()
    },

    async read(range) {
      const now = Date.now()
      const oldest = kept.length === KEPT ? kept[0].at : startedAt
      const since = Math.max(oldest, now - RANGE_SECONDS[range] * 1000)
      const samples = kept.filter((s) => s.at >= since)
      const routes = [...new Set(samples.map((s) => s.route))]

      return {
        source: 'memory',
        readAt: new Date(now).toISOString(),
        since: new Date(since).toISOString(),
        requests: samples.length,
        delay: delay(samples.map((s) => s.ms)),
        errors: failures(samples),
        refused: samples.filter((s) => s.status === 429).length,
        database: delay(samples.flatMap((s) => s.dbMs ?? [])),
        routes: worthALook(
          routes.map((route) => {
            const own = samples.filter((s) => s.route === route)
            return { route, requests: own.length, errors: failures(own), ...delay(own.map((s) => s.ms))! }
          }),
        ),
        live: null,
        notes: [],
      }
    },
  }
}
