import { CASES } from '@/data/cases'
import { CODING_PROBLEMS } from '@/data/coding'
import type { BankDifficulty } from '@/data/questionBank'
import type { RoleId } from '@/data/roles'
import { SQL_PROBLEMS } from '@/data/sql'

export type PracticeType = 'code' | 'sql' | 'cases'
export const TYPE_LABEL: Record<PracticeType, string> = { code: 'Coding', sql: 'SQL', cases: 'Cases' }
const TYPES = Object.keys(TYPE_LABEL) as PracticeType[]

/**
 * The headings on the Practice page, in the order to learn them. An item is under the one that has its
 * first topic. Older addresses use the ids, as `?topic=`.
 */
const TOPICS = [
  { id: 'Array', title: 'Arrays and hashing', first: ['Array'] },
  { id: 'Two pointers', title: 'Two pointers, windows', first: ['Two pointers', 'Sliding window'] },
  { id: 'Binary search', title: 'Search, stacks, heaps', first: ['Binary search', 'Binary search on answer', 'Monotonic stack', 'Heap'] },
  { id: 'Greedy', title: 'Greedy', first: ['Greedy'] },
  { id: 'Dynamic programming', title: 'Dynamic programming', first: ['Dynamic programming'] },
  { id: 'Graph', title: 'Graphs and grids', first: ['Graph', 'Grid'] },
  { id: 'Bit manipulation', title: 'Bit manipulation', first: ['Bit manipulation'] },
  { id: 'SQL', title: 'SQL', first: ['Joins', 'Self-joins', 'Aggregation', 'Subqueries', 'Window functions'] },
  { id: 'Guesstimate', title: 'Guesstimates', first: ['Guesstimate'] },
  { id: 'Business', title: 'Business cases', first: ['Business'] },
  { id: 'Product', title: 'Product cases', first: ['Product'] },
] as const
type TopicId = (typeof TOPICS)[number]['id']

/**
 * What each role is asked for, most asked first. It follows the question bank's topics for the role and
 * what the write-ups on the company pages say about its tests:
 * - Quant tests have some coding, and the bank gives quant guesstimates but no SQL and no cases.
 * - Finance is mostly cases. A fifth of its write-ups mention an easy coding test, and a few mention SQL.
 * - AI / ML asks for SQL more than for any coding topic.
 * - FMCG has cases and no coding at all.
 * - Core has a coding question in some tests, bits for embedded work, and cases about plants.
 */
const FOR_ROLE: Record<RoleId, TopicId[]> = {
  sde: ['Array', 'Two pointers', 'Binary search', 'Greedy', 'Dynamic programming', 'Graph', 'Bit manipulation', 'SQL'],
  quant: ['Array', 'Two pointers', 'Binary search', 'Greedy', 'Dynamic programming', 'Bit manipulation', 'Guesstimate'],
  consult: ['Business', 'Guesstimate', 'Product'],
  finance: ['Business', 'Guesstimate', 'SQL', 'Array'],
  aiml: ['SQL', 'Array', 'Two pointers', 'Binary search', 'Graph'],
  fmcg: ['Business', 'Guesstimate'],
  core: ['Array', 'Bit manipulation', 'Business'],
}

export type PracticeItem = {
  id: string
  title: string
  type: PracticeType
  difficulty: BankDifficulty
  topics: string[]
  /** The title of its heading. */
  heading: string
  /** Only a case has a length. */
  minutes?: number
  href: string
}
export type PracticeTopic = { id: string; title: string; items: PracticeItem[] }

/** The roles that coding problems are tagged for. For the others, a topic brings all of its problems. */
const TAGGED = new Set(CODING_PROBLEMS.flatMap((p) => p.roles))
const suits = new Map(CODING_PROBLEMS.map((p) => [p.id, p.roles]))

const EASIEST_FIRST: BankDifficulty[] = ['Easy', 'Medium', 'Hard']

function listed(
  type: PracticeType,
  base: string,
  { id, title, difficulty, topics, minutes }: Omit<PracticeItem, 'type' | 'heading' | 'href'>,
): PracticeItem {
  const heading = TOPICS.find((t) => (t.first as readonly string[]).includes(topics[0]))?.title ?? topics[0]
  return { id, title, type, difficulty, topics, minutes, heading, href: `${base}/${id}` }
}

const ITEMS = [
  ...CODING_PROBLEMS.map((p) => listed('code', '/practice', p)),
  ...SQL_PROBLEMS.map((p) => listed('sql', '/practice/sql', p)),
  ...CASES.map((c) => listed('cases', '/practice/case', { ...c, topics: [c.kind] })),
].sort((a, b) => EASIEST_FIRST.indexOf(a.difficulty) - EASIEST_FIRST.indexOf(b.difficulty))

/** Everything there is to practise: what the role is asked for by topic, and what is left by type. */
export function practiceFor(role?: RoleId): { own: PracticeTopic[]; rest: PracticeTopic[] } {
  const inTopic = (title: string) =>
    ITEMS.filter((p) => p.heading === title && (!role || !TAGGED.has(role) || (suits.get(p.id)?.includes(role) ?? true)))
  const own = (role ? FOR_ROLE[role] : [])
    .map((id) => TOPICS.find((t) => t.id === id)!)
    .map(({ id, title }) => ({ id, title, items: inTopic(title) }))

  const taken = new Set(own.flatMap((t) => t.items))
  const order = TOPICS.map((t) => t.title as string)
  const rest = TYPES.map((type) => {
    const label = TYPE_LABEL[type]
    const partial = [...taken].some((p) => p.type === type)
    return {
      id: type,
      title: partial ? `More ${label.toLowerCase()}` : label,
      items: ITEMS.filter((p) => p.type === type && !taken.has(p)).sort(
        (a, b) => order.indexOf(a.heading) - order.indexOf(b.heading),
      ),
    }
  }).filter((t) => t.items.length)
  return { own, rest }
}

/** The links around one problem: back to its list, and to its neighbours of the same type in that list. */
export function linksAround(id: string, role?: RoleId) {
  const { own, rest } = practiceFor(role)
  const all = [...own, ...rest].flatMap((t) => t.items)
  const here = all.find((p) => p.id === id)!
  const same = all.filter((p) => p.type === here.type)
  const index = same.indexOf(here)
  const borrowed = rest.find((t) => t.items.includes(here))
  return {
    listHref: borrowed ? `/practice?topic=${borrowed.id}` : '/practice',
    previousHref: same[index - 1]?.href,
    nextHref: same[index + 1]?.href,
  }
}
