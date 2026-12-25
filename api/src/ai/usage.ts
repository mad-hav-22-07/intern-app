import { and, eq, sql } from 'drizzle-orm'
import { indiaDay } from '../day'
import type { Db } from '../db/client'
import { aiUsage } from '../db/schema'

/** What is counted: a column of `ai_usage`. */
type Use = 'count' | 'checks' | 'failedChecks' | 'interviews'

/** Uses up one and says how many are left. Null when none were. */
export async function claimUse(db: Db, userId: string, day: string, use: Use, limit: number): Promise<number | null> {
  // One statement, so requests sent at the same moment can't all pass the check.
  const [row] = await db
    .insert(aiUsage)
    .values({ userId, day, [use]: 1 })
    .onConflictDoUpdate({
      target: [aiUsage.userId, aiUsage.day],
      set: { [use]: sql`${aiUsage[use]} + 1` },
      setWhere: sql`${aiUsage[use]} < ${limit}`,
    })
    .returning({ used: aiUsage[use] })
  return row ? limit - row.used : null
}

/** Gives one back, and says how many are left. */
export async function returnUse(db: Db, userId: string, day: string, use: Use, limit: number): Promise<number> {
  const [row] = await db
    .update(aiUsage)
    .set({ [use]: sql`${aiUsage[use]} - 1` })
    .where(and(eq(aiUsage.userId, userId), eq(aiUsage.day, day)))
    .returning({ used: aiUsage[use] })
  return limit - row.used
}

export async function usesLeft(db: Db, userId: string, use: Use, limit: number): Promise<number> {
  const [row] = await db
    .select({ used: aiUsage[use] })
    .from(aiUsage)
    .where(and(eq(aiUsage.userId, userId), eq(aiUsage.day, indiaDay())))
  // The limit may have been lowered since the first use today.
  return Math.max(0, limit - (row?.used ?? 0))
}
