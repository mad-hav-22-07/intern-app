import { z } from 'zod'
import { canBeSeen, typedText } from './common'

/** About 1,000 words, which is more than anyone writes in the time a case gives. */
export const MAX_ANSWER = 6000

export const feedbackInput = z.object({
  caseId: z.string().max(100),
  answer: typedText.max(MAX_ANSWER).refine(canBeSeen, 'Write your answer first.'),
  /** Whether our worked solution is open on the page. If not, the feedback doesn't give it away. */
  solutionOpened: z.boolean(),
})
export type FeedbackInput = z.infer<typeof feedbackInput>

export const feedbackStatus = z.object({
  /** False until there is a model to ask. */
  on: z.boolean(),
  checksLeftToday: z.number().int(),
})
export type FeedbackStatus = z.infer<typeof feedbackStatus>

/** What each kind of case is judged on, in the order to show it. A short case gives no figures: it is a question of the day. */
export const CASE_PARTS = {
  Guesstimate: [
    { id: 'split', label: 'Split' },
    { id: 'assumptions', label: 'Assumptions' },
    { id: 'sums', label: 'Sums' },
    { id: 'answer', label: 'Final answer' },
    { id: 'check', label: 'Cross-check' },
  ],
  Business: [
    { id: 'approach', label: 'What decides it' },
    { id: 'figures', label: 'Use of the figures' },
    { id: 'sums', label: 'Sums' },
    { id: 'recommendation', label: 'Recommendation' },
    { id: 'risks', label: 'Risks' },
  ],
  Product: [
    { id: 'problem', label: 'Finding the problem' },
    { id: 'evidence', label: 'Use of the evidence' },
    { id: 'sums', label: 'Sums' },
    { id: 'decision', label: 'Decision' },
    { id: 'measure', label: 'Measuring it' },
  ],
  'Short case': [
    { id: 'structure', label: 'Structure' },
    { id: 'focus', label: 'What comes first' },
    { id: 'sums', label: 'Sums' },
    { id: 'recommendation', label: 'Conclusion' },
    { id: 'risks', label: 'What would change it' },
  ],
} as const
export type CheckedKind = keyof typeof CASE_PARTS

export const feedbackPart = z.object({
  id: z.string(),
  label: z.string(),
  state: z.enum(['good', 'needs work', 'missing']),
})
export type FeedbackPart = z.infer<typeof feedbackPart>

export const feedbackProblem = z.object({
  /** The `id` of the part it is about. */
  part: z.string(),
  /** The student's own words, exactly as typed. Null when the problem is something that isn't there. */
  quote: z.string().nullable(),
  wrong: z.string(),
  why: z.string(),
  fix: z.string(),
  /** The corrected calculation with its result, worked out by our code. Null when the fix needs none or has it in its words. */
  sum: z.string().nullable(),
})
export type FeedbackProblem = z.infer<typeof feedbackProblem>

export const caseFeedback = z.object({
  /** Where the answer stands, in a sentence. One about wrong sums may follow. */
  standing: z.string(),
  parts: z.array(feedbackPart),
  /** Worst first. Empty for a good answer. */
  problems: z.array(feedbackProblem),
  /** Each with the student's own words. Often empty. */
  works: z.array(z.object({ quote: z.string(), why: z.string() })),
  /** The one thing to do first next time. */
  next: z.string(),
})
export type CaseFeedback = z.infer<typeof caseFeedback>

export const feedbackReply = z.object({ feedback: caseFeedback, checksLeftToday: z.number().int() })
export type FeedbackReply = z.infer<typeof feedbackReply>
