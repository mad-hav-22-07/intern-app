import { randomUUID } from 'node:crypto'
import type { Competition, CompetitionInput } from '@shared/contracts/competitions'
import { and, asc, eq, ne, sql } from 'drizzle-orm'
import type { Db } from '../../db/client'
import { competitions } from '../../db/schema'
import { badRequest, notFound } from '../../errors'

// A removed listing keeps its row under this tag, so loading competitions.json can't bring it back.
export const REMOVED = 'removed'

const visible = ne(competitions.tag, REMOVED)

const toCompetition = (row: typeof competitions.$inferSelect) =>
  ({ ...row, startsAt: row.startsAt.toISOString() }) as Competition

function refuseIfClosed(startsAt: Date, durationMins: number | null) {
  if (startsAt.getTime() + (durationMins ?? 0) * 60_000 <= Date.now()) {
    throw badRequest('That date has passed. Students only see listings that are still open.')
  }
}

export async function listOpen(db: Db) {
  const closesAt = sql`${competitions.startsAt} + coalesce(${competitions.durationMins}, 0) * interval '1 minute'`
  const rows = await db
    .select()
    .from(competitions)
    .where(and(visible, sql`${closesAt} > now()`))
    .orderBy(asc(competitions.startsAt), asc(competitions.id))
  return rows.map(toCompetition)
}

export async function add(db: Db, input: CompetitionInput) {
  const startsAt = new Date(input.startsAt)
  refuseIfClosed(startsAt, input.durationMins)
  const [row] = await db
    .insert(competitions)
    .values({ ...input, startsAt, id: randomUUID() })
    .returning()
  return toCompetition(row)
}

export async function edit(db: Db, id: string, changes: Partial<CompetitionInput>) {
  const [current] = await db
    .select()
    .from(competitions)
    .where(and(eq(competitions.id, id), visible))
  if (!current) throw notFound('Competition')

  const startsAt = changes.startsAt ? new Date(changes.startsAt) : current.startsAt
  const durationMins = changes.durationMins === undefined ? current.durationMins : changes.durationMins
  if (changes.startsAt || changes.durationMins !== undefined) refuseIfClosed(startsAt, durationMins)
  const [row] = await db
    .update(competitions)
    .set({ ...changes, startsAt, updatedAt: new Date() })
    .where(and(eq(competitions.id, id), visible))
    .returning()
  if (!row) throw notFound('Competition')
  return toCompetition(row)
}

export async function remove(db: Db, id: string) {
  const [row] = await db
    .update(competitions)
    .set({ tag: REMOVED, updatedAt: new Date() })
    .where(and(eq(competitions.id, id), visible))
    .returning({ id: competitions.id })
  if (!row) throw notFound('Competition')
}
