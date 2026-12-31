import { z } from 'zod'
import { canBeSeen, typedText } from './common'

/* Marking a written guesstimate the way an interviewer would: 16 checks, points out of 100 and a label.
   The model only says Yes, Partly or No for each check and quotes the answer. Our code adds the points. */

/** About 1,000 words. */
export const MAX_MARKED_ANSWER = 6000
export const MARKS_A_DAY = 10

export const LEVELS = ['Yes', 'Partly', 'No'] as const
export const LABELS = ['Distinctive', 'Very good', 'Good', 'Adequate', 'Insufficient'] as const

export const markingInput = z.object({
  caseId: z.string().max(100),
  answer: typedText.max(MAX_MARKED_ANSWER).refine(canBeSeen, 'Write your answer first.'),
})
export type MarkingInput = z.infer<typeof markingInput>

export const markingStatus = z.object({
  /** False until there is a Gemini key. */
  on: z.boolean(),
  /** The cases that have the details the marking needs. */
  caseIds: z.array(z.string()),
  marksLeftToday: z.number().int(),
})
export type MarkingStatus = z.infer<typeof markingStatus>

export const markedCheck = z.object({
  id: z.string(),
  step: z.string(),
  label: z.string(),
  level: z.enum(LEVELS),
  points: z.number(),
  outOf: z.number(),
  /** The student's own words that earned the level. Null for No. */
  quote: z.string().nullable(),
  why: z.string(),
})
export type MarkedCheck = z.infer<typeof markedCheck>

export const markedStep = z.object({ step: z.string(), points: z.number(), outOf: z.number() })
export type MarkedStep = z.infer<typeof markedStep>

export const caseMark = z.object({
  /** False for an empty answer, "idk" or one that only gives the marker orders. */
  attempt: z.boolean(),
  total: z.number(),
  label: z.enum(LABELS),
  steps: z.array(markedStep),
  checks: z.array(markedCheck),
  /** Points taken off, for example for a monthly figure when a daily one was asked. */
  deduction: z.object({ points: z.number(), reason: z.string() }).nullable(),
  /** Why the label is lower than the points alone would give. */
  cap: z.string().nullable(),
  feedback: z.object({ bestPart: z.string(), fixFirst: z.string(), tryThis: z.string() }),
})
export type CaseMark = z.infer<typeof caseMark>

export const markingReply = z.object({ mark: caseMark, marksLeftToday: z.number().int() })
export type MarkingReply = z.infer<typeof markingReply>
