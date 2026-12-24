import { competition, competitionInput } from '@shared/contracts/competitions'
import { eq, sql } from 'drizzle-orm'
import { z } from 'zod'
import listings from '../../../data/competitions.json'
import type { Db } from '../../db/client'
import { competitions } from '../../db/schema'

/**
 * Loads competitions.json. Safe to run at every deploy: it adds new listings and corrects ones nobody
 * has touched, and skips any row an admin has edited or removed.
 */
export async function seedCompetitions(db: Db) {
  const rows = z
    .array(competition)
    .parse(listings)
    .map((c) => ({ ...c, startsAt: new Date(c.startsAt) }))
  const fromFile = Object.fromEntries(
    competitionInput.keyof().options.map((key) => [key, sql`excluded.${sql.identifier(competitions[key].name)}`]),
  )
  await db
    .insert(competitions)
    .values(rows)
    .onConflictDoUpdate({
      target: competitions.id,
      set: fromFile,
      // Both default to now() on insert, and every admin change moves updated_at.
      setWhere: eq(competitions.updatedAt, competitions.createdAt),
    })
}
