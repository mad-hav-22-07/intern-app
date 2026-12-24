import { expect, test } from 'vitest'
import { itemsUpdate } from '@shared/contracts/me'
import { doneKind } from '@/lib/browserProgress'
import { ALL_PROBLEMS } from './problems'
import { STUDY_TRACKS, trackItemIds } from './quant'
import { QUESTION_BANK } from './questionBank'
import { COMMON_SECTION, RESUME_SECTION, ROLES } from './roles'
import { copiesOf } from './sameQuestion'
import { SQL_PROBLEMS } from './sql'

/** The Set counts a row that two roles share once. */
const resources = [...new Set([...ROLES.flatMap((r) => r.sections), RESUME_SECTION, COMMON_SECTION].flatMap((s) => s.resources))]
const trackItems = STUDY_TRACKS.flatMap((t) => t.groups.flatMap((g) => g.items))
/** The Brainstellar tracker shows the bank's own entries. */
const bankIds = new Set(QUESTION_BANK.map((q) => q.id))
const ids = [
  ...QUESTION_BANK.map((q) => q.id),
  ...trackItems.filter((i) => !(bankIds.has(i.id) && i.id.startsWith('bs-'))).map((i) => i.id),
  ...resources.map((r) => r.id),
]
const TOPICS = new Set([
  'Accounting', 'Aerospace', 'Aptitude', 'Arrays', 'Backtracking', 'Behavioural', 'Binary search', 'Biotech',
  'Bit manipulation', 'C and C++', 'CS fundamentals', 'Case competitions', 'Cases', 'Chemical', 'Civil',
  'Corporate finance', 'DP', 'Data interpretation', 'Databases', 'Debugging', 'Deep learning', 'Design', 'Digital design',
  'Discrete maths', 'Economics', 'Electrical', 'Graphs', 'Greedy', 'Group discussion', 'Growth', 'Guesstimates',
  'Hashing', 'Heap', 'Intervals', 'Linear algebra', 'Linked list', 'Logic puzzles', 'Machine learning',
  'Manufacturing', 'Market entry', 'Markets', 'Materials', 'Maths', 'Matrix', 'Mechanical', 'Mixed sets',
  'Naval architecture', 'Networks', 'OOP', 'Operating systems', 'Operations and supply chain',
  'Options and futures', 'Pricing', 'Probability', 'Product cases', 'Profitability', 'Python', 'SQL',
  'Sliding window', 'Sorting', 'Stack', 'Statistics', 'Strategy', 'Strings', 'Trees', 'Trie', 'Two pointers',
  'Valuation', 'Verbal',
])

test('no id is used twice', () => {
  const all = [...ids, ...ALL_PROBLEMS.map((p) => p.id), ...SQL_PROBLEMS.map((p) => p.id)]
  expect(all.filter((id, i) => all.indexOf(id) !== i)).toEqual([])
})

test('the server accepts every id, and none is counted as a solved problem', () => {
  const refused = ids.filter(
    (id) => !itemsUpdate.safeParse({ kind: 'resource', ids: [id], done: true, log: true }).success,
  )
  expect(refused).toEqual([])
  expect(ids.filter((id) => doneKind(id) === 'problem')).toEqual([])
})

test('every question has a known role, a known topic, and a page of its own', () => {
  const roles = ROLES.map((r) => r.id)
  const wrong = QUESTION_BANK.filter(
    (q) =>
      !q.roles.length ||
      !q.topics.length ||
      q.roles.some((r) => !roles.includes(r)) ||
      q.topics.some((t) => !TOPICS.has(t)) ||
      !q.url.startsWith('https://'),
  )
  expect(wrong.map((q) => q.id)).toEqual([])
  expect(new Set(QUESTION_BANK.map((q) => q.url)).size).toBe(QUESTION_BANK.length)
})

test('every tracker is reached from a role, and every item in one opens a secure page', () => {
  const tracks = resources.flatMap((r) => r.track ?? [])
  expect([...new Set(tracks)].sort()).toEqual(STUDY_TRACKS.map((t) => t.id).sort())
  expect(trackItems.filter((i) => i.url && !i.url.startsWith('https://'))).toEqual([])
  expect(STUDY_TRACKS.filter((t) => !trackItemIds(t).length)).toEqual([])
})

test('a question in the bank and in a tracker ticks in both when they open the same page', () => {
  for (const [bank, tracker] of [
    ['cses-1725', 'cses-set-1725'],
    ['hdl-exams-ece241_2014_q1c', 'hdl-set-exams-ece241_2014_q1c'],
    ['stern-session14test', 'dam-cf-14'],
    ['xlri-temple-shop', 'xlri-set-all-cases-temple-shop'],
    ['atc-dp-i', 'edpc-i'],
    ['lc-second-highest-salary', 'sql50-second-highest-salary'],
  ]) {
    expect(copiesOf(bank)).toContain(tracker)
    expect(copiesOf(tracker)).toContain(bank)
  }

  const trackerUrls = new Set(trackItems.map((i) => i.url))
  const alone = QUESTION_BANK.filter((q) => trackerUrls.has(q.url) && !q.id.startsWith('bs-') && copiesOf(q.id).length === 1)
  expect(alone.map((q) => q.id)).toEqual([])
})

test('lectures that share one page don’t tick each other', () => {
  expect(copiesOf('mit-l1')).toEqual(['mit-l1'])
})
