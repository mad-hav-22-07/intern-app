import { z } from 'zod'
import { maybe, words } from '../feedback/reply'

const reviewed = z.object({
  /** Has the model read to the last answer before it judges. Nobody sees it. */
  ended: maybe,
  state: z.enum(['good', 'weak', 'missing']),
  problems: z.array(z.object({ quote: maybe, wrong: words, why: words, fix: words })),
})

/** The review the model has to send back, with a field for each question, so that none is forgotten. Nothing in it is trusted until `check.ts` has been through it. */
export function reviewShape(asked: number[]) {
  return z.object({
    questions: z.object(Object.fromEntries(asked.map((number) => [`question${number}`, reviewed]))),
    works: z.array(z.object({ question: z.number(), quote: maybe, why: words })),
    standing: words,
    next: words,
  })
}
export type ReviewReply = z.infer<ReturnType<typeof reviewShape>>
