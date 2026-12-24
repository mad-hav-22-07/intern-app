import { createHash } from 'node:crypto'
import type { Company } from '@shared/contracts/bluebook'
import { notInArray, sql } from 'drizzle-orm'
import { COMPANIES } from '../../../data/bluebook'
import type { Db } from '../../db/client'
import { bluebookEntries } from '../../db/schema'

const CURRENCIES: [string, string][] = [
  ['₹', 'rupees'],
  ['€', 'euros'],
  ['£', 'pounds'],
  ['HK$', 'hong kong dollars'],
  ['$', 'dollars'],
  ['SGD', 'singapore dollars'],
]

/**
 * Everything in an entry as searchable lines. It covers every field, because the loader compares
 * this text to decide whether anything changed.
 */
export function searchTextOf(c: Company): string {
  const currencies = CURRENCIES.filter(([sign]) => c.stipend?.includes(sign)).map(([, word]) => word)
  return [
    c.role,
    `${c.profile} ${c.edition} ${c.day ?? ''}`,
    `Location ${c.location ?? 'not stated'}`,
    `Stipend ${c.stipend ?? 'not stated'} ${currencies.join(' ')}`,
    `CTC ${c.ctc ?? 'not stated'}`,
    `CGPA cutoff ${c.cgpaCutoff ?? 'not stated'}`,
    `Branches ${c.allBranches ? 'all' : ''} ${c.depts.join(' ')}`,
    `Applied ${c.applied ?? '-'}, shortlisted ${c.shortlisted ?? '-'}, offers ${c.offers ?? '-'}`,
    ...c.rounds,
    c.jd,
    ...c.feedback,
    ...(c.prepareTopics ?? []),
  ]
    .join('\n')
    .replaceAll('C++', 'cpp')
}

type Row = typeof bluebookEntries.$inferInsert

const toRow = (c: Company): Row => ({
  id: c.id,
  edition: c.edition,
  profile: c.profile,
  name: c.name,
  data: c,
  searchText: searchTextOf(c),
})

const md5 = (s: string) => createHash('md5').update(s).digest('hex')
const fingerprintOf = (rows: Row[]) =>
  md5(
    rows
      .map((r) => r.id + md5(r.name + r.searchText))
      .sort()
      .join(''),
  )

// The Data API caps the size of one request.
const ROWS_PER_INSERT = 60

/**
 * Makes `bluebook_entries` match the entries in the code, and says how many rows it wrote. When
 * they already match, that costs one small query.
 */
export async function loadBluebook(db: Db, companies: Company[] = COMPANIES): Promise<number> {
  const rows = companies.map(toRow)
  const [stored] = await db
    .select({
      fingerprint: sql<string | null>`md5(string_agg(
        ${bluebookEntries.id} || md5(${bluebookEntries.name} || ${bluebookEntries.searchText}), ''
        order by ${bluebookEntries.id} collate "C"
      ))`,
    })
    .from(bluebookEntries)
  if (stored.fingerprint === fingerprintOf(rows)) return 0

  await db.transaction(async (tx) => {
    await tx.delete(bluebookEntries).where(
      notInArray(
        bluebookEntries.id,
        rows.map((r) => r.id),
      ),
    )
    for (let i = 0; i < rows.length; i += ROWS_PER_INSERT) {
      await tx
        .insert(bluebookEntries)
        .values(rows.slice(i, i + ROWS_PER_INSERT))
        .onConflictDoUpdate({
          target: bluebookEntries.id,
          set: {
            edition: sql`excluded.edition`,
            profile: sql`excluded.profile`,
            name: sql`excluded.name`,
            data: sql`excluded.data`,
            searchText: sql`excluded.search_text`,
          },
        })
    }
  })
  return rows.length
}
