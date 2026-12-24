import { z } from 'zod'
import { dayKey, isoTime } from './common'

const amount = z.number().int().nonnegative()
const tally = z.object({ today: amount, week: amount, total: amount })
export type Tally = z.infer<typeof tally>

/** Counts only. Never add a name, an email or a list of students. */
export const peopleStats = z.object({
  readAt: isoTime,
  joined: tally,
  /** Students with something counted that day. */
  active: tally,
  posts: tally,
  comments: tally,
  friendships: tally,
  challenges: tally,
  aiQuestions: tally,
  /** The last 30 days, oldest first. */
  days: z.array(z.object({ day: dayKey, joined: amount, active: amount })),
})
export type PeopleStats = z.infer<typeof peopleStats>

export const SERVER_RANGES = ['hour', 'day', 'week'] as const
export const serverQuery = z.object({ range: z.enum(SERVER_RANGES) })
export type ServerRange = z.infer<typeof serverQuery>['range']

/** Milliseconds. Half the requests beat `median`, and 5% take longer than `slowest`. */
const delay = z.object({ median: amount, slowest: amount })
export type Delay = z.infer<typeof delay>

/** Null means there was nothing to measure, or it could not be read. `notes` says which. */
export const serverStats = z.object({
  source: z.enum(['memory', 'cloudwatch']),
  readAt: isoTime,
  since: isoTime,
  requests: amount.nullable(),
  delay: delay.nullable(),
  /** Answers with a 5xx status, crashes and timeouts. */
  errors: amount.nullable(),
  /** Stopped by our own rate limit, or turned away by AWS. */
  refused: amount.nullable(),
  /** Time one request spends waiting for the database. */
  database: delay.nullable(),
  /** Slowest first. A route is a pattern such as `GET /api/forum/posts/:id`, never a real address. */
  routes: z.array(delay.extend({ route: z.string(), requests: amount, errors: amount })).nullable(),
  /** Known only on AWS: the most copies of the API at once, and the most database it used. */
  live: z
    .object({
      copies: amount.nullable(),
      databaseUnits: z.number().nullable(),
      databasePercent: z.number().nullable(),
    })
    .nullable(),
  notes: z.array(z.string()),
})
export type ServerStats = z.infer<typeof serverStats>
