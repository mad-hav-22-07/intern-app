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

/** Null means there was nothing to measure, or it could not be read. `notes` says which. */
export const serverStats = z.object({
  source: z.enum(['memory', 'cloudwatch']),
  readAt: isoTime,
  since: isoTime,
  requests: amount.nullable(),
  /** Without requests that waited for the database to wake, or for Claude to write. */
  delay: delay.nullable(),
  /** Answers with a 5xx status, crashes and timeouts. */
  errors: amount.nullable(),
  /** Told by our own limits to slow down. */
  refused: amount.nullable(),
  /** Time the requests in `delay` spent waiting for the database. */
  database: delay.nullable(),
  /** Requests that waited for the database to wake, from start to end. */
  waking: delay.nullable(),
  /** Slowest first. A route is a pattern such as `GET /api/forum/posts/:id`, never a real address. */
  routes: z
    .array(
      z.object({
        route: z.string(),
        requests: amount,
        errors: amount,
        /** Null if all of them waited for the database to wake. */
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
      /** The most minutes in a row that requests kept it busy at its limit, without its start-up work. */
      databaseFullMinutes: amount.nullable(),
    })
    .nullable(),
  notes: z.array(z.string()),
})
export type ServerStats = z.infer<typeof serverStats>
