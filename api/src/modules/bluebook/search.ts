import type { Company } from '@shared/contracts/bluebook'
import { sql } from 'drizzle-orm'
import { cutoffOf, takesBranch } from '../../../../src/lib/bluebookInsights'
import { COMPANIES } from '../../../data/bluebook'
import type { Db } from '../../db/client'
import { bluebookEntries } from '../../db/schema'
import { searchWords, type Reading } from './question'

/** How well Postgres full-text search matches each entry, from 0 to 1. */
async function textMatches(db: Db, words: string[]): Promise<Map<string, number>> {
  if (!words.length) return new Map()
  // `searchWords` allows only letters and digits, so nothing here can be tsquery syntax.
  const query = sql`to_tsquery('english', ${words.join(' | ')})`
  const rows = await db
    .select({ id: bluebookEntries.id, rank: sql<number>`ts_rank(${bluebookEntries.search}, ${query})` })
    .from(bluebookEntries)
    .where(sql`${bluebookEntries.search} @@ ${query}`)
  const best = Math.max(...rows.map((r) => r.rank))
  return new Map(rows.map((r) => [r.id, r.rank / best]))
}

/** Whether an entry fits every fixed condition in the question. */
export const fits = (c: Company, r: Reading) =>
  (!r.named.length || r.named.includes(c)) &&
  (!r.profiles.length || r.profiles.includes(c.profile)) &&
  (!r.editions.length || r.editions.includes(c.edition)) &&
  r.depts.every((dept) => takesBranch(c, dept)) &&
  (r.cgpa === null || (cutoffOf(c) ?? Infinity) <= r.cgpa)

const stem = (word: string) => word.replace(/(ing|ers?|ed|es|s)$/, '')
export const mentions = (text: string, words: string[]) =>
  words.filter((w) => text.toLowerCase().includes(stem(w))).length

function score(c: Company, r: Reading, words: string[], text: Map<string, number>): number {
  const conditions =
    Number(r.profiles.includes(c.profile)) +
    Number(r.editions.includes(c.edition)) +
    r.depts.filter((dept) => takesBranch(c, dept)).length +
    Number(r.cgpa !== null && (cutoffOf(c) ?? Infinity) <= r.cgpa)
  const share = (from: string) => (words.length ? mentions(from, words) / words.length : 0)
  return (
    2 * conditions +
    2 * (text.get(c.id) ?? 0) +
    2 * share(c.role) +
    2 * share(c.rounds.join('\n')) +
    share((c.prepareTopics ?? []).join('\n'))
  )
}

/** The entries that best fit a question, best first. Embeddings would join the score here. */
export async function findEntries(db: Db, reading: Reading, limit: number): Promise<Company[]> {
  const words = searchWords(reading)
  const text = await textMatches(db, words)
  const pool = reading.named.length ? reading.named : COMPANIES
  return pool
    .map((c) => ({ c, score: score(c, reading, words, text) }))
    .filter((x) => reading.named.length || x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.c)
}
