import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { COMPANIES } from '../../../data/bluebook'
import { openLocalDb, type Db } from '../../db/client'
import { bluebookEntries } from '../../db/schema'
import { computedAnswer } from './numbers'
import { readQuestion } from './question'
import { findEntries } from './search'
import { QUESTIONS } from './search.questions'
import { loadBluebook, searchTextOf } from './seed'

let db: Db
let close: () => Promise<void>
beforeAll(async () => {
  ;({ db, close } = await openLocalDb())
  await loadBluebook(db)
})
afterAll(() => close())

const search = (question: string) => findEntries(db, readQuestion({ question }), 5)

describe('search', () => {
  test('finds a right entry in the top 5 for at least 95% of student questions', async () => {
    const missed: string[] = []
    for (const [question, expected] of QUESTIONS) {
      const found = await search(question)
      if (!found.some((c) => (Array.isArray(expected) ? expected.includes(c.id) : expected(c)))) {
        missed.push(question)
      }
    }
    // Full-text search can't read "no": this one needs AI or embeddings.
    expect(missed).toEqual(['companies with no online test, only interviews'])
  })

  test('returns nothing for a question the book has nothing on', async () => {
    expect(await search('hostel curfew')).toEqual([])
  })

  test('query operators in a question are just text', async () => {
    await expect(search("sql' | ! & ( <-> :* \\ '; drop table users; --")).resolves.toBeInstanceOf(Array)
  })
})

describe('questions answered from numbers', () => {
  const answer = (question: string) => computedAnswer(readQuestion({ question }))

  test('a median says how many entries it is based on', () => {
    expect(answer('median cutoff for consulting')).toBe(
      'The median CGPA cutoff is 7.5, from the 4 of 10 consulting entries that state a firm cutoff. The range is 7 to 9.',
    )
  })

  test('two profiles are compared, not blended', () => {
    expect(answer('average stipend quant vs sde')?.split('\n')).toHaveLength(2)
  })

  test('counts every entry, not only the closest ones', () => {
    const quant = COMPANIES.filter((c) => c.profile === 'quant')
    const forMech = quant.filter((c) => c.allBranches || c.depts.includes('ME'))
    expect(answer('which quant firms take mech students')).toContain(`${forMech.length} quant entries open to ME`)
  })

  test('a CGPA lists the entries whose cutoff it meets', () => {
    const open = COMPANIES.filter((c) => ['6+', '6.00+', '6.5+', '> 6.0'].includes(c.cgpaCutoff ?? ''))
    expect(open).toHaveLength(4)
    const found = answer('my cgpa is 6.8 where can i apply')
    expect(found).toMatch(/^4 entries state a cutoff of 6.8 or lower: /)
    for (const { name } of open) expect(found).toContain(name.replace(/\s*\(.*?\)/g, ''))
  })

  test.each([
    ['names a company', 'cgpa cutoff for goldman'],
    ['has a condition the rules cannot check', 'which quant firms ask probability to mech students'],
    ['asks for advice', 'how do i prepare for consulting'],
  ])('leaves a question alone when it %s', (_, question) => {
    expect(answer(question)).toBeNull()
  })
})

describe('loading', () => {
  const [first, second] = COMPANIES

  test('writes only when the entries change, and removes dropped ones', async () => {
    expect(await loadBluebook(db)).toBe(0)
    expect(await loadBluebook(db, [{ ...first, offers: 99 }, second])).toBe(2)
    expect(await loadBluebook(db, [{ ...first, offers: 99 }, second])).toBe(0)
    const rows = await db.select().from(bluebookEntries)
    expect(rows.map((r) => r.id).sort()).toEqual([first.id, second.id].sort())
    expect(rows.find((r) => r.id === first.id)?.data.offers).toBe(99)
  })

  test('the search text covers every field, so any edit is noticed', () => {
    const full = {
      ...first,
      day: 'Day 1',
      ctc: '30 LPA',
      allBranches: false,
      applied: 100,
      shortlisted: 10,
      offers: 1,
      prepareTopics: ['SQL'],
    }
    for (const key of Object.keys(full) as (keyof typeof full)[]) {
      if (key === 'id' || key === 'name') continue
      const value = full[key]
      const edited =
        typeof value === 'number' ? value + 1 : typeof value === 'boolean' ? !value : Array.isArray(value) ? [...value, 'x'] : `${value}x`
      expect(searchTextOf({ ...full, [key]: edited }), key).not.toBe(searchTextOf(full))
    }
  })
})
