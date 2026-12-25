import type { Delay, ServerRange, ServerStats } from '@shared/contracts/admin'
import { UNKNOWN_ADDRESS, type RequestSample } from '../../traffic'

export type ServerNumbers = {
  record: (sample: RequestSample) => void
  read: (range: ServerRange) => Promise<ServerStats>
}

export const RANGE_SECONDS: Record<ServerRange, number> = { hour: 3600, day: 86_400, week: 604_800 }

/** Left out of the numbers: this tab is slow on AWS, and nobody waits for the other two. */
export const IGNORED_ROUTES = ['GET /api/admin/server', 'GET /api/health', 'POST /api/wake']

/** It takes as long as Claude writes, which says nothing about our server. */
export const CLAUDE_ROUTE = 'POST /api/assistant'

/** Anyone can send thousands to made-up addresses. They answer at once and would hide a slow server. */
const isIgnored = (route: string) => IGNORED_ROUTES.includes(route) || route.endsWith(UNKNOWN_ADDRESS)

type Route = NonNullable<ServerStats['routes']>[number]

/** The eight slowest, and every route that failed. */
export const worthALook = (routes: Route[]) =>
  routes
    .sort((a, b) => (b.delay?.slowest ?? 0) - (a.delay?.slowest ?? 0))
    .filter((r, i) => (i < 8 && r.delay) || r.errors > 0)

const KEPT = 10_000

function delay(times: number[]): Delay | null {
  if (!times.length) return null
  const sorted = times.toSorted((a, b) => a - b)
  const at = (share: number) => sorted[Math.ceil(share * sorted.length) - 1]
  return { requests: sorted.length, median: at(0.5), slowest: at(0.95), longest: at(1) }
}

const failures = (samples: RequestSample[]) => samples.filter((s) => s.status >= 500).length

/** For one server that stays up, such as a laptop. Lambda runs many short-lived copies. */
export function inMemory(): ServerNumbers {
  const startedAt = Date.now()
  const kept: (RequestSample & { at: number })[] = []

  return {
    record(sample) {
      if (isIgnored(sample.route)) return
      kept.push({ ...sample, at: Date.now() })
      if (kept.length > KEPT) kept.shift()
    },

    async read(range) {
      const now = Date.now()
      const oldest = kept.length === KEPT ? kept[0].at : startedAt
      const since = Math.max(oldest, now - RANGE_SECONDS[range] * 1000)
      const samples = kept.filter((s) => s.at >= since)
      const routes = [...new Set(samples.map((s) => s.route))]
      const awake = samples.filter((s) => !s.wakeMs)
      const ours = awake.filter((s) => s.route !== CLAUDE_ROUTE)

      return {
        source: 'memory',
        readAt: new Date(now).toISOString(),
        since: new Date(since).toISOString(),
        requests: samples.length,
        delay: delay(ours.map((s) => s.ms)),
        errors: failures(samples),
        refused: samples.filter((s) => s.status === 429).length,
        database: delay(ours.flatMap((s) => s.dbMs ?? [])),
        waking: delay(samples.filter((s) => s.wakeMs).map((s) => s.ms)),
        routes: worthALook(
          routes.map((route) => {
            const own = samples.filter((s) => s.route === route)
            const times = awake.filter((s) => s.route === route).map((s) => s.ms)
            return { route, requests: own.length, errors: failures(own), delay: delay(times) }
          }),
        ),
        live: null,
        notes: [],
      }
    },
  }
}
