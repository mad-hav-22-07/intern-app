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

/**
 * How long `requests` of them took, in milliseconds. Half beat `median`, 5% take longer than `slowest`, and
 * one took `longest`.
 */
const delay = z.object({ requests: amount, median: amount, slowest: amount, longest: amount })
export type Delay = z.infer<typeof delay>

/**
 * They take as long as Claude writes, which says nothing about our server. The log query in `cloudwatch.ts` has
 * room for six: its `case` allows ten branches, and four are for something else.
 */
export const CLAUDE_ROUTES = [
  'POST /api/assistant',
  'POST /api/feedback',
  'POST /api/interviews/:id/turns',
  'POST /api/interviews/:id/hint',
  'POST /api/interviews/:id/review',
]

/** Milliseconds. More than this is slow. */
export const SLOW = { median: 300, slowest: 2000, database: 200 }
/** With fewer, the slowest 5% is one unlucky request. */
export const ENOUGH_REQUESTS = 20

/** An address slow for enough people that someone should look into it. */
export const isSlowRoute = ({ route, delay }: { route: string; delay: Delay | null }) =>
  delay !== null &&
  !CLAUDE_ROUTES.includes(route) &&
  delay.requests >= ENOUGH_REQUESTS &&
  (delay.median > SLOW.median || delay.slowest > SLOW.slowest)

/** Null means there was nothing to measure, or it could not be read. `notes` says which. */
export const serverStats = z.object({
  source: z.enum(['memory', 'cloudwatch']),
  readAt: isoTime,
  since: isoTime,
  requests: amount.nullable(),
  /** Without requests that waited for the database to wake, or for Claude to write. */
  delay: delay.nullable(),
  /** Answers with a 5xx status, crashes and timeouts. Without `waking.askedAgain`. */
  errors: amount.nullable(),
  /** Told by our own limits to slow down. */
  refused: amount.nullable(),
  /** Time the requests in `delay` spent waiting for the database. */
  database: delay.nullable(),
  /** Null if nobody met a sleeping database. */
  waking: z
    .object({
      /** Answers that only said it is waking. The site asks again by itself, so they aren't errors. */
      askedAgain: amount,
      /** Requests that waited for it, from start to end. Only those that had reached it before do. */
      waited: delay.nullable(),
      /** Those of them that failed because it took too long. They are in `errors` too. */
      gaveUp: amount,
      /** Nothing has reached the database since a request last found it asleep and left without an answer. */
      stillAsleep: z.boolean(),
    })
    .nullable(),
  /** Slowest first. A route is a pattern such as `GET /api/forum/posts/:id`, never a real address. */
  routes: z
    .array(
      z.object({
        route: z.string(),
        requests: amount,
        /** Without those that gave up on a sleeping database, which is no fault of the route. */
        errors: amount,
        /** Null if all of them met a sleeping database. */
        delay: delay.nullable(),
      }),
    )
    .nullable(),
  /** Known only on AWS. */
  live: z
    .object({
      /** The most copies of the API at once. */
      copies: amount.nullable(),
      /** Refused by AWS because every copy was busy. */
      turnedAway: amount.nullable(),
      /** Times the database went from asleep to awake. */
      databaseWakes: amount.nullable(),
      /** The most database it used. */
      databaseUnits: z.number().nullable(),
      databasePercent: z.number().nullable(),
      /** Minutes that requests kept it busy at its limit, once it did so for 5 of any 10. Not its start-up work. */
      databaseFullMinutes: amount.nullable(),
    })
    .nullable(),
  notes: z.array(z.string()),
})
export type ServerStats = z.infer<typeof serverStats>
