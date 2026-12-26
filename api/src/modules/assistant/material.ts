import type { RoleId } from '@shared/contracts/common'
import { INTERVIEWS_OPEN } from '@shared/interviewsOpen'
import { CASES } from '@/data/cases'
import { CODING_PROBLEMS, CODING_ROUNDS } from '@/data/coding'
import { EXAM_TEMPLATES, toRound } from '@/data/examTemplates'
import { ROUNDS } from '@/data/interviews'
import { STUDY_TRACKS } from '@/data/quant'
import { QUESTION_BANK } from '@/data/questionBank'
import { ROLE_MAP } from '@/data/roles'
import { SQL_PROBLEMS } from '@/data/sql'
import { listPapers } from '../exams/service'

/* The site's own material, from the files its pages read. Titles and topics only, never a solution, a test or an answer. */

/** `about` tells Claude what a kind holds. `name` is for the student. */
export const MATERIAL_KINDS = {
  study: { name: 'study material', about: 'books, sheets and courses, in the order to use them' },
  coding: { name: 'coding problems', about: 'problems solved and judged on this site' },
  sql: { name: 'SQL problems', about: 'the same for SQL, whatever the role' },
  cases: { name: 'practice cases', about: 'guesstimates, business and product cases, whatever the role' },
  bank: { name: 'question bank', about: 'published interview questions, by topic. Give a topic to get titles' },
  mocks: INTERVIEWS_OPEN
    ? { name: 'mock papers and interviews', about: 'timed papers, coding rounds and mock interviews' }
    : { name: 'mock papers', about: 'timed papers and coding rounds' },
}

type Item = { title: string; difficulty: string; topics: string[] }

const problem = ({ title, difficulty, topics }: Item) => `${title} (${difficulty}; ${topics.join(', ')})`
const about = (topic?: string) => (line: string) => !topic || line.toLowerCase().includes(topic)

function tally(items: Item[]): string[] {
  const topics = new Map<string, number>()
  for (const { topics: own } of items) for (const t of own) topics.set(t, (topics.get(t) ?? 0) + 1)
  return [...topics].sort((a, b) => b[1] - a[1]).map(([topic, count]) => `${topic}: ${count}`)
}

export const MATERIAL: Record<keyof typeof MATERIAL_KINDS, (role: RoleId, topic?: string) => string[]> = {
  study: (role, topic) =>
    ROLE_MAP[role].sections
      .flatMap(({ title, resources }) =>
        resources.map((r) => {
          const track = STUDY_TRACKS.find((t) => t.id === r.track)
          const items = track?.groups.reduce((sum, group) => sum + group.items.length, 0)
          return [
            `${title}: ${r.title}${r.by ? ` by ${r.by}` : ''}. ${r.note ?? ''}`.trim(),
            r.effort && `Takes ${r.effort}.`,
            items && `Our tracker has ${items} items for it.`,
          ]
            .filter(Boolean)
            .join(' ')
        }),
      )
      .filter(about(topic)),
  coding: (role, topic) => CODING_PROBLEMS.filter((p) => p.roles.includes(role)).map(problem).filter(about(topic)),
  sql: (_role, topic) => SQL_PROBLEMS.map(problem).filter(about(topic)),
  cases: (_role, topic) =>
    CASES.map((c) => `${c.title} (${c.kind}, ${c.difficulty}, ${c.minutes} minutes)`).filter(about(topic)),
  bank: (role, topic) => {
    const items = QUESTION_BANK.filter((q) => q.roles.includes(role))
    if (!topic) return [`${items.length} questions. By topic:`, ...tally(items)]
    const found = items.filter((q) => about(topic)(problem(q)))
    return found.length ? [`${found.length} questions, such as:`, ...found.slice(0, 20).map((q) => `${problem(q)}, from ${q.source}`)] : []
  },
  mocks: (role, topic) =>
    [
      ...listPapers()
        .filter((p) => p.role === role)
        .map((p) => `Paper: ${p.title}, ${p.questionCount} questions in ${p.minutes} minutes (${p.difficulty})`),
      ...[...EXAM_TEMPLATES.map(toRound), ...CODING_ROUNDS]
        .filter((r) => r.role === role)
        .map((r) => `Coding round: ${r.title}, ${r.problemIds.length} ${r.problemIds.length === 1 ? 'problem' : 'problems'} in ${r.minutes} minutes (${r.difficulty})`),
      ...(INTERVIEWS_OPEN ? ROUNDS[role] : []).map((r) => `Mock interview: ${r.label}, ${r.minutes} minutes. ${r.desc}`),
    ].filter(about(topic)),
}
