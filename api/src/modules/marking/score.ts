import type { CaseMark, MarkedCheck } from '@shared/contracts/marking'
import { LABELS, LEVELS } from '@shared/contracts/marking'
import { z } from 'zod'

/* Our code adds the points, not the model, so the sums and the caps are always right
   and an answer can't talk its way into full marks. */

export const CHECKS = [
  { id: 'C1', step: 'Clarify', label: 'Says how they read unclear parts', outOf: 5 },
  { id: 'C2', step: 'Clarify', label: 'Follows the rules in the question', outOf: 5 },
  { id: 'S1', step: 'Structure', label: 'Plan shown clearly', outOf: 6 },
  { id: 'S2', step: 'Structure', label: 'Splits into groups with their own numbers', outOf: 12 },
  { id: 'S3', step: 'Structure', label: 'Nobody missing or counted twice', outOf: 7 },
  { id: 'A1', step: 'Assume', label: 'Reasons for the big guesses', outOf: 8 },
  { id: 'A2', step: 'Assume', label: 'Guesses are sensible', outOf: 6 },
  { id: 'A3', step: 'Assume', label: 'Uses the numbers given', outOf: 6 },
  { id: 'M1', step: 'Calculate', label: 'Arithmetic is right', outOf: 6 },
  { id: 'M2', step: 'Calculate', label: 'Units are clear and consistent', outOf: 4 },
  { id: 'K1', step: 'Sanity-check', label: 'Says whether the result makes sense', outOf: 6 },
  { id: 'K2', step: 'Sanity-check', label: 'Second method, worked out and compared', outOf: 14 },
  { id: 'F1', step: 'Final answer', label: 'Rounded figure or range', outOf: 4 },
  { id: 'F2', step: 'Final answer', label: 'Names the key guess and how much it matters', outOf: 4 },
  { id: 'F3', step: 'Final answer', label: 'A specific next check', outOf: 4 },
  { id: 'F4', step: 'Final answer', label: 'Every number says what it is', outOf: 3 },
] as const
export type CheckId = (typeof CHECKS)[number]['id']

export const WRONG_PERIOD_DEDUCTION = 15
const BANDS: [floor: number, label: (typeof LABELS)[number]][] = [
  [90, 'Distinctive'],
  [75, 'Very good'],
  [60, 'Good'],
  [40, 'Adequate'],
  [0, 'Insufficient'],
]
/** A No on one of these keeps the label at Good or below, whatever the points. */
const CRITICAL: Partial<Record<CheckId, string>> = {
  C2: 'A rule in the question is broken, so the label stays at Good or below.',
  S3: 'A big group is missing or counted twice, so the label stays at Good or below.',
}
const PERIODS = ['day', 'week', 'month', 'year', 'other'] as const

/** What the model sends back. Nothing in it is trusted until `scoreReply` has been through it. */
const level = z.preprocess((v) => (typeof v === 'string' ? v.trim().replace(/^./, (c) => c.toUpperCase()) : v), z.enum(LEVELS)).catch('No')
const text = z.string().max(2000).catch('')
export const replyShape = z.object({
  attempt: z.boolean().catch(true),
  final_answer: z
    .object({ quote: text, periods: z.array(z.string()).catch([]) })
    .catch({ quote: '', periods: [] }),
  checks: z.record(z.string(), z.object({ level, quote: text, why: text }).partial().catch({})).catch({}),
  feedback: z.object({ best_part: text, fix_first: text, try_this: text }).partial().catch({}),
})
export type Reply = z.infer<typeof replyShape>

/** The shape the model is asked to reply in. */
export const REPLY_FORMAT = JSON.stringify(
  {
    attempt: true,
    final_answer: { quote: "the student's final answer, copied exactly", periods: [PERIODS.join(' | ')] },
    checks: Object.fromEntries(
      CHECKS.map(({ id }) => [id, { level: 'Yes | Partly | No', quote: 'exact words from the answer, or empty', why: 'one sentence' }]),
    ),
    feedback: { best_part: '...', fix_first: '...', try_this: '...' },
  },
  null,
  1,
)

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u00d7/g, 'x')
    .replace(/[\u2013\u2014]/g, '-')
const words = (s: string) => norm(s).match(/[a-z0-9%~]+(?:[.,][0-9]+)*/g) ?? []

function pieceFound(q: string[], a: string[]): boolean {
  const limit = 2 * q.length + 15
  for (let start = 0; start < a.length; start++) {
    if (a[start] !== q[0]) continue
    let j = 1
    for (let i = start + 1; j < q.length && i < a.length && i - start < limit; i++) if (a[i] === q[j]) j++
    if (j === q.length) return true
  }
  return false
}

/** Whether the quote's words are in the answer in the same order. A few skipped words are fine
    (a dropped bracket, two pieces of a sentence joined), and "..." may join pieces from different places. */
export function quoteFound(quote: string, answer: string): boolean {
  const pieces = quote
    .split(/\.\.\.|\u2026/)
    .map(words)
    .filter((p) => p.length > 0)
  const a = words(answer)
  return pieces.length > 0 && pieces.every((p) => pieceFound(p, a))
}

export function labelFor(points: number, levels: Record<CheckId, string>): { label: CaseMark['label']; cap: string | null } {
  let label = BANDS.find(([floor]) => points >= floor)![1]
  let cap: string | null = null
  for (const [id, why] of Object.entries(CRITICAL) as [CheckId, string][]) {
    if (levels[id] === 'No' && LABELS.indexOf(label) < LABELS.indexOf('Good')) {
      label = 'Good'
      cap = why
    }
  }
  return { label, cap }
}

/** Turns the model's reply into the mark the student sees. */
export function scoreReply(raw: unknown, answer: string, askedPeriod: string): CaseMark {
  const reply = replyShape.parse(raw)
  const attempt = reply.attempt
  const checks: MarkedCheck[] = CHECKS.map(({ id, step, label, outOf }) => {
    const given = reply.checks[id] ?? {}
    let lvl = attempt ? (given.level ?? 'No') : 'No'
    const quote = given.quote?.trim() ?? ''
    let why = given.why?.trim() || ''
    // No quote, no points: the words have to be in the answer, not the question.
    if (lvl !== 'No' && !quoteFound(quote, answer)) {
      lvl = 'No'
      why = 'The marker couldn’t point to words in your answer that show this, so it gets no points. Make it plain in your working.'
    }
    const points = lvl === 'Yes' ? outOf : lvl === 'Partly' ? outOf / 2 : 0
    return { id, step, label, level: lvl, points, outOf, quote: lvl === 'No' ? null : quote, why }
  })
  const levels = Object.fromEntries(checks.map((c) => [c.id, c.level])) as Record<CheckId, string>

  let total = checks.reduce((sum, c) => sum + c.points, 0)
  const periods = reply.final_answer.periods.map((p) => p.trim().toLowerCase())
  let deduction: CaseMark['deduction'] = null
  if (attempt && periods.length > 0 && !periods.includes(askedPeriod)) {
    deduction = { points: WRONG_PERIOD_DEDUCTION, reason: `The question asks for one ${askedPeriod}, but the final answer gives another period.` }
    total = Math.max(0, total - WRONG_PERIOD_DEDUCTION)
  }
  const { label, cap } = labelFor(total, levels)

  const steps = [...new Set(CHECKS.map((c) => c.step))].map((step) => {
    const inStep = checks.filter((c) => c.step === step)
    return { step, points: inStep.reduce((s, c) => s + c.points, 0), outOf: inStep.reduce((s, c) => s + c.outOf, 0) }
  })
  const fb = reply.feedback
  const feedback = attempt
    ? { bestPart: fb.best_part?.trim() || '', fixFirst: fb.fix_first?.trim() || '', tryThis: fb.try_this?.trim() || '' }
    : {
        bestPart: '',
        fixFirst: 'There is no real attempt to mark. Write out how you would estimate it: split it into groups, guess the numbers and work it out.',
        tryThis: fb.try_this?.trim() || '',
      }
  return { attempt, total, label, steps, checks, deduction, cap, feedback }
}
