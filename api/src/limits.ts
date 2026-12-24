import { count, eq, type SQL } from 'drizzle-orm'
import type { PgTable } from 'drizzle-orm/pg-core'
import type { Db } from './db/client'
import { users } from './db/schema'
import { AppError } from './errors'

export const HOUR_MS = 3_600_000
export const DAY_MS = 24 * HOUR_MS

type Limit = { table: PgTable; mine: SQL | undefined; max: number; message: string }

/**
 * Call it after adding a row, in the same transaction. If the student now has more than `max` rows
 * that match `mine`, it throws, and the new one is undone. Locking their account first makes requests
 * sent at the same moment take turns. Otherwise none of them would see the others, and all would pass.
 */
export async function limitRows(tx: Db, userId: string, { table, mine, max, message }: Limit) {
  await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('no key update')
  const [{ rows }] = await tx.select({ rows: count() }).from(table).where(mine)
  if (rows > max) throw new AppError(429, 'too_many_requests', message)
}
