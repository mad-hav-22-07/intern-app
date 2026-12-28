import { competition, competitionInput } from '@shared/contracts/competitions'
import { and, eq, notInArray, sql } from 'drizzle-orm'
import { z } from 'zod'
import listings from '../../../data/competitions.json'
import type { Db } from '../../db/client'
import { competitions } from '../../db/schema'
import { REMOVED } from './service'

// `add` in service.ts gives a listing a UUID. Those in the file have readable ids.
const ADDED_BY_ADMIN = '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'

/**
 * Loads competitions.json. Safe to run at every deploy: it adds new listings, corrects ones nobody has
 * touched and hides ones that left the file. It skips any row an admin has added, edited or removed.
 */
export async function seedCompetitions(db: Db) {
  const rows = z
    .array(competition)
    .parse(listings)
    .map((c) => ({ ...c, startsAt: new Date(c.startsAt) }))
  const fromFile = Object.fromEntries(
    competitionInput.keyof().options.map((key) => [key, sql`excluded.${sql.identifier(competitions[key].name)}`]),
  )
  // Both default to now() on insert, and every admin change moves updated_at.
  const untouched = eq(competitions.updatedAt, competitions.createdAt)
  await db
    .insert(competitions)
    .values(rows)
    .onConflictDoUpdate({
      target: competitions.id,
      set: fromFile,
      setWhere: untouched,
    })
  // updated_at stays as it was, so a listing that comes back to the file is shown again.
  await db
    .update(competitions)
    .set({ tag: REMOVED })
    .where(and(untouched, sql`${competitions.id} !~ ${ADDED_BY_ADMIN}`, notInArray(competitions.id, rows.map((c) => c.id))))
}
