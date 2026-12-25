import { CASE_PARTS } from '@shared/contracts/feedback'
import { z } from 'zod'
import type { CaseKind } from '@/data/cases'

export const words = z.string().trim().min(1).max(1200)
/** The model writes "" when there is nothing to put here. */
export const maybe = z.string().trim().max(1200)

/** What the model has to send back. Nothing in it is trusted until `check.ts` has been through it. */
export function replyShape(kind: CaseKind) {
  const ids = CASE_PARTS[kind].map((part) => part.id)
  const state = z.enum(['good', 'weak', 'missing'])
  return z.object({
    attempt: z.enum(['real', 'empty', 'unrelated']),
    sums: z.array(z.object({ quote: maybe, sum: maybe, says: maybe, leadsTo: maybe })),
    problems: z.array(z.object({ part: z.enum(ids), quote: maybe, wrong: words, why: words, fix: words, sum: maybe })),
    works: z.array(z.object({ quote: maybe, why: words })),
    parts: z.object(Object.fromEntries(ids.map((id) => [id, state]))),
    standing: words,
    next: words,
  })
}
export type Reply = z.infer<ReturnType<typeof replyShape>>
