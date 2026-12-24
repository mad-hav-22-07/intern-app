import { and, count, eq, gt, gte, sql, type SQL } from 'drizzle-orm'
import { unionAll, type PgColumn } from 'drizzle-orm/pg-core'
import type { PeopleStats, Tally } from '@shared/contracts/admin'
import { shiftDay } from '@shared/streak'
import { indiaDay } from '../../day'
import type { Db } from '../../db/client'
import {
  activityDays,
  aiUsage,
  challenges,
  forumComments,
  forumPosts,
  friendships,
  users,
} from '../../db/schema'

type Counted = Exclude<keyof PeopleStats, 'readAt' | 'days'>

const CHART_DAYS = 30

const startOf = (day: string) => new Date(`${day}T00:00:00+05:30`)

/** One row: how much happened today, in the last 7 days, and in all. */
const tally = (what: Counted, amount: SQL, today: SQL, week: SQL) => {
  const number = (value: SQL) => sql`coalesce(${value}, 0)`.mapWith(Number)
  return {
    what: sql<Counted>`${what}::text`.as('what'),
    today: number(sql`${amount} filter (where ${today})`).as('today'),
    week: number(sql`${amount} filter (where ${week})`).as('week'),
    total: number(amount).as('total'),
  }
}

export async function peopleStats(db: Db): Promise<PeopleStats> {
  const today = indiaDay()
  const week = shiftDay(today, -6)
  const firstDay = shiftDay(today, 1 - CHART_DAYS)
  const byTime = (at: PgColumn) => [gte(at, startOf(today)), gte(at, startOf(week))] as const
  const byDay = (day: PgColumn) => [gte(day, today), gte(day, week)] as const
  const rows = sql`count(*)`
  const joinedOn = sql<string>`(${users.createdAt} at time zone 'Asia/Kolkata')::date::text`

  const [tallies, joined, active] = await Promise.all([
    unionAll(
      db.select(tally('joined', rows, ...byTime(users.createdAt))).from(users),
      db
        .select(tally('active', sql`count(distinct ${activityDays.userId})`, ...byDay(activityDays.day)))
        .from(activityDays)
        .where(gt(activityDays.count, 0)),
      db.select(tally('posts', rows, ...byTime(forumPosts.createdAt))).from(forumPosts),
      db
        .select(tally('comments', rows, ...byTime(forumComments.createdAt)))
        .from(forumComments)
        .where(eq(forumComments.deleted, false)),
      db
        .select(tally('friendships', rows, ...byTime(friendships.acceptedAt)))
        .from(friendships)
        .where(eq(friendships.status, 'accepted')),
      db.select(tally('challenges', rows, ...byTime(challenges.createdAt))).from(challenges),
      db.select(tally('aiQuestions', sql`sum(${aiUsage.count})`, ...byDay(aiUsage.day))).from(aiUsage),
    ),
    db
      .select({ day: joinedOn, students: count() })
      .from(users)
      .where(gte(users.createdAt, startOf(firstDay)))
      .groupBy(joinedOn),
    db
      .select({ day: activityDays.day, students: count() })
      .from(activityDays)
      .where(and(gte(activityDays.day, firstDay), gt(activityDays.count, 0)))
      .groupBy(activityDays.day),
  ])

  const counts = Object.fromEntries(
    tallies.map(({ what, ...numbers }) => [what, numbers]),
  ) as Record<Counted, Tally>
  const joinedBy = new Map(joined.map((d) => [d.day, d.students]))
  const activeBy = new Map(active.map((d) => [d.day, d.students]))
  return {
    readAt: new Date().toISOString(),
    ...counts,
    days: Array.from({ length: CHART_DAYS }, (_, i) => {
      const day = shiftDay(firstDay, i)
      return { day, joined: joinedBy.get(day) ?? 0, active: activeBy.get(day) ?? 0 }
    }),
  }
}
