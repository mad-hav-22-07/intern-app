import { and, count, eq, inArray, like, ne, sql } from 'drizzle-orm'
import {
  ITEM_KINDS,
  type ActivityKind,
  type ItemKind,
  type ItemsUpdate,
  type Me,
  type ProfileUpdate,
  type TodayCount,
} from '@shared/contracts/me'
import type { User } from '../../auth'
import { indiaDay } from '../../day'
import type { Db } from '../../db/client'
import { activityDays, progressItems, users } from '../../db/schema'
import { limitRows } from '../../limits'

/** How many of each count toward one day, so a streak can't be clicked up. */
const DAILY_LIMIT: Record<ActivityKind, number> = {
  forum: 3,
  'mock-interview': 3,
  'mock-exam': 3,
  manual: 1,
}

/** Bulk ticks and contests get this date, so clearing one later never takes activity off today. */
const NEVER_COUNTED = new Date(0)

/** Rows that count activity for the daily limits. Not an item, so `/me` never returns them. */
const ACTIVITY_ROW = 'activity'

/** Far more than the site has. `getMe` returns them all, and the Data API refuses results over 1 MB. */
const MAX_ITEMS = 6000

const limitItems = (tx: Db, userId: string) =>
  limitRows(tx, userId, {
    table: progressItems,
    mine: and(eq(progressItems.userId, userId), ne(progressItems.kind, ACTIVITY_ROW)),
    max: MAX_ITEMS,
    message: `One account can hold ${MAX_ITEMS} ticked items. Clear some to add more.`,
  })

export async function getMe(db: Db, user: User): Promise<Me> {
  const [rows, days] = await Promise.all([
    db
      .select({ kind: progressItems.kind, id: progressItems.itemId })
      .from(progressItems)
      .where(and(eq(progressItems.userId, user.id), inArray(progressItems.kind, [...ITEM_KINDS]))),
    db
      .select({ day: activityDays.day, count: activityDays.count })
      .from(activityDays)
      .where(eq(activityDays.userId, user.id)),
  ])
  const items: Me['items'] = { resource: [], competition: [], daily: [], problem: [] }
  for (const row of rows) items[row.kind as ItemKind].push(row.id)
  return {
    profile: user,
    items,
    activity: Object.fromEntries(days.map((d) => [d.day, d.count])),
    dailyGoal: user.dailyGoal,
    today: indiaDay(),
  }
}

export async function updateProfile(db: Db, userId: string, changes: ProfileUpdate): Promise<User> {
  const targetRoles = changes.targetRoles && [...new Set(changes.targetRoles)]
  const [user] = await db
    .update(users)
    .set({ ...changes, targetRoles, updatedAt: new Date() })
    .where(eq(users.id, userId))
    .returning()
  return user
}

export async function setDailyGoal(db: Db, userId: string, dailyGoal: number): Promise<void> {
  await db.update(users).set({ dailyGoal, updatedAt: new Date() }).where(eq(users.id, userId))
}

/** Adds to today's count, or takes away without going below zero. */
async function moveToday(db: Db, userId: string, day: string, by: number): Promise<TodayCount> {
  if (by === 0) {
    const [row] = await db
      .select({ count: activityDays.count })
      .from(activityDays)
      .where(and(eq(activityDays.userId, userId), eq(activityDays.day, day)))
    return { today: day, count: row?.count ?? 0 }
  }
  const [row] = await db
    .insert(activityDays)
    .values({ userId, day, count: Math.max(by, 0) })
    .onConflictDoUpdate({
      target: [activityDays.userId, activityDays.day],
      set: { count: sql`greatest(${activityDays.count} + ${by}, 0)` },
    })
    .returning({ count: activityDays.count })
  return { today: day, count: row.count }
}

/** Aurora's Data API refuses a statement over 64 KB, and each row adds about 30 characters. */
const ROWS_PER_INSERT = 500

/** Saves items that aren't saved yet and returns how many were new. */
async function addItems(db: Db, userId: string, items: { kind: string; id: string }[], createdAt: Date) {
  let added = 0
  for (let i = 0; i < items.length; i += ROWS_PER_INSERT) {
    const rows = items.slice(i, i + ROWS_PER_INSERT)
    const saved = await db
      .insert(progressItems)
      .values(rows.map(({ kind, id }) => ({ userId, kind, itemId: id, createdAt })))
      .onConflictDoNothing()
      .returning({ id: progressItems.itemId })
    added += saved.length
  }
  return added
}

export async function updateItems(db: Db, userId: string, change: ItemsUpdate): Promise<TodayCount> {
  const now = new Date()
  const today = indiaDay(now)
  return db.transaction(async (tx) => {
    if (change.done) {
      const items = change.ids.map((id) => ({ kind: change.kind, id }))
      // A contest on the calendar is a plan, not something done.
      const counts = change.log && change.kind !== 'competition'
      const added = await addItems(tx, userId, items, counts ? now : NEVER_COUNTED)
      await limitItems(tx, userId)
      return moveToday(tx, userId, today, counts ? added : 0)
    }
    // One JSON value, because the Data API takes no arrays and 1200 parameters is a lot.
    const ids = sql`(select jsonb_array_elements_text(${JSON.stringify(change.ids)}::jsonb))`
    const removed = await tx
      .delete(progressItems)
      .where(
        and(
          eq(progressItems.userId, userId),
          eq(progressItems.kind, change.kind),
          inArray(progressItems.itemId, ids),
        ),
      )
      .returning({ at: progressItems.createdAt })
    const countedToday = removed.filter((item) => indiaDay(item.at) === today).length
    return moveToday(tx, userId, today, -countedToday)
  })
}

export async function logActivity(db: Db, userId: string, kind: ActivityKind): Promise<TodayCount> {
  const now = new Date()
  const today = indiaDay(now)
  const prefix = `${today}:${kind}:`
  return db.transaction(async (tx) => {
    const [used] = await tx
      .select({ count: count() })
      .from(progressItems)
      .where(
        and(
          eq(progressItems.userId, userId),
          eq(progressItems.kind, ACTIVITY_ROW),
          like(progressItems.itemId, `${prefix}%`),
        ),
      )
    if (used.count >= DAILY_LIMIT[kind]) return moveToday(tx, userId, today, 0)
    const added = await addItems(tx, userId, [{ kind: ACTIVITY_ROW, id: prefix + (used.count + 1) }], now)
    return moveToday(tx, userId, today, added)
  })
}

export async function importItems(
  db: Db,
  user: User,
  items: Partial<Record<ItemKind, string[]>>,
): Promise<Me> {
  const rows = Object.entries(items).flatMap(([kind, ids]) => ids.map((id) => ({ kind, id })))
  await db.transaction(async (tx) => {
    await addItems(tx, user.id, rows, NEVER_COUNTED)
    await limitItems(tx, user.id)
  })
  return getMe(db, user)
}
