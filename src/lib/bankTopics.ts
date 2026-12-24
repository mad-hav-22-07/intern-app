import { QUESTION_BANK, type BankItem } from '@/data/questionBank'
import { ROLE_MAP, type RoleId } from '@/data/roles'

/** Where a question is listed: under its first topic, or under the role it is borrowed from. */
export type BankTopic = { id: string; title: string; questions: BankItem[]; borrowed: boolean }
export type BankPart = { title?: string; topics: BankTopic[] }

/**
 * Quant and SDE have too many topics for one flat list. Within a part they are in the order to learn them,
 * and quant's parts have the names its study material uses.
 */
const PARTS: Partial<Record<RoleId, [title: string, topics: string[]][]>> = {
  quant: [
    ['Probability and statistics', ['Probability', 'Statistics', 'Discrete maths', 'Linear algebra']],
    ['Puzzles', ['Logic puzzles', 'Strategy', 'Guesstimates']],
    ['Markets and games', ['Markets', 'Options and futures']],
    ['Coding and maths', ['Maths', 'Strings', 'Heap', 'DP', 'Design', 'CS fundamentals', 'C and C++']],
  ],
  sde: [
    [
      'Arrays and strings',
      ['Arrays', 'Hashing', 'Strings', 'Two pointers', 'Sliding window', 'Sorting', 'Binary search', 'Intervals', 'Matrix', 'Stack'],
    ],
    ['Lists, trees and graphs', ['Linked list', 'Trees', 'Trie', 'Heap', 'Graphs']],
    ['Techniques', ['Backtracking', 'Greedy', 'DP', 'Bit manipulation', 'Maths', 'Probability', 'Strategy', 'Mixed sets']],
    ['Computer science', ['CS fundamentals', 'OOP', 'C and C++', 'SQL', 'Design', 'Debugging']],
    ['Interview', ['Behavioural']],
  ],
}

/** A role's questions by topic. Questions that are mainly for another role come last, under that role's name. */
export function bankFor(role: RoleId): BankPart[] {
  const own = new Map<string, BankTopic>()
  const borrowed = new Map<string, BankTopic>()
  for (const q of QUESTION_BANK) {
    if (!q.roles.includes(role)) continue
    const from = q.roles[0]
    const [list, id, title] =
      from === role ? [own, q.topics[0], q.topics[0]] : [borrowed, `from-${from}`, ROLE_MAP[from].label]
    if (!list.has(id)) list.set(id, { id, title, questions: [], borrowed: list === borrowed })
    list.get(id)!.questions.push(q)
  }

  const bySize = (a: BankTopic, b: BankTopic) => b.questions.length - a.questions.length
  const parts: BankPart[] = []
  for (const [title, names] of PARTS[role] ?? []) {
    const topics = names.flatMap((name) => own.get(name) ?? [])
    for (const t of topics) own.delete(t.id)
    parts.push({ title, topics })
  }
  parts.push({ title: parts.length ? 'More' : undefined, topics: [...own.values()].sort(bySize) })
  parts.push({ title: 'Borrowed from other roles', topics: [...borrowed.values()].sort(bySize) })
  return parts.filter((p) => p.topics.length)
}
