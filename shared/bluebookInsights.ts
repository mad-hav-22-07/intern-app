import type { Company } from '@shared/contracts/bluebook'

const HEDGED = /informal|appreciated|expected|no (formal|official|strict)|(?<!backlogs )preferred/i

/**
 * The CGPA cutoff an entry states as a rule. "~8 recommended" is advice, so it gives null.
 * Where the cutoff depends on the branch, this is the first and lowest one.
 */
export function cutoffOf(c: Company): number | null {
  const raw = c.cgpaCutoff?.trim() ?? ''
  if (HEDGED.test(raw)) return null
  const n = Number(/^(?:minimum |>=? ?)?(\d+(?:\.\d+)?)/i.exec(raw)?.[1])
  return n > 0 && n <= 10 ? n : null
}

/**
 * Rupees a month, only when the entry leads with that. Totals, other currencies and amounts with
 * no period give null, because turning them into a monthly figure would be a guess. A range gives
 * its lower end.
 */
export function monthlyStipendOf(c: Company): number | null {
  const amount = /^(?:₹|INR)\s*([\d,]+)(?:\s*[–-]\s*[\d,]+)?\s*\/\s*month/.exec(c.stipend ?? '')?.[1]
  return amount ? Number(amount.replaceAll(',', '')) : null
}

export const roundsOf = (c: Company): number | null => c.rounds.length || null

export type Spread = { median: number; low: number; high: number; count: number }

/** Null when no entry has the number. `count` says how many did. */
export function spread(entries: Company[], read: (c: Company) => number | null): Spread | null {
  const values = entries.map(read).filter((n) => n !== null).sort((a, b) => a - b)
  if (!values.length) return null
  const mid = values.length / 2
  const median =
    values.length % 2 ? values[Math.floor(mid)] : (values[mid - 1] + values[mid]) / 2
  return { median, low: values[0], high: values[values.length - 1], count: values.length }
}

export const takesBranch = (c: Company, dept: string) => !!c.allBranches || c.depts.includes(dept)

const ROUND_KINDS = {
  test: /\b(tests?|assessments?|OA|hackerrank|quiz|exam|coding (round|challenge|contest)|written|aptitude)\b/i,
  discussion: /group discussion|\bGD\b/i,
}

/** Whether an entry lists this kind of round. "No test, no GD" doesn't count as either. */
export const hasRound = (c: Company, kind: keyof typeof ROUND_KINDS) =>
  c.rounds.some((round) => ROUND_KINDS[kind].test(round.replace(/\bno (test|GD)( or GD)?/gi, '')))

const RESOURCES: [string, RegExp][] = [
  ['LeetCode', /leetcode/i],
  ['Codeforces', /codeforces/i],
  ["Striver's sheets", /striver/i],
  ['Brainstellar', /brainstellar/i],
  ['50 Challenging Problems in Probability', /50 challenging/i],
  ['Heard on the Street', /heard on the street/i],
  ['Green Book (quant interviews)', /green book|practical guide to quant/i],
  ['CSES', /\bcses\b/i],
  ['NeetCode', /neetcode/i],
  ['GeeksforGeeks', /geeksforgeeks|\bgfg\b/i],
  ['PuzzledQuant', /puzzled ?quant/i],
  ['Consulting casebooks', /casebook|case compendium|case interviews cracked/i],
]

/** How many entries tell students to practise with each sheet, site or book, most named first. */
export function resourcesNamed(entries: Company[]): { name: string; count: number }[] {
  return RESOURCES.map(([name, pattern]) => ({
    name,
    count: entries.filter((c) => c.prepareTopics?.some((topic) => pattern.test(topic))).length,
  }))
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count)
}
