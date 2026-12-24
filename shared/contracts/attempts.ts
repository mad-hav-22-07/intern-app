import { z } from 'zod'
import { isoTime, roleId, typedText, uuid } from './common'
import { examReview } from './exams'
import { challenge } from './friends'

/** The newest this many are kept for each student. */
export const MAX_ATTEMPTS = 200
/** For one problem. The page cuts longer code before sending it. */
export const MAX_CODE = 20_000

/** The id of a paper or a problem. */
const slug = z.string().max(80).regex(/^[\w-]+$/)

/** Control characters take six bytes each once saved, and Postgres refuses the null one and half an emoji. */
const UNSAVEABLE = /[^\P{Cc}\t\n\r]|\p{Cs}/gu

export const roundProblem = z
  .object({
    problemId: slug,
    title: typedText.min(1).max(120),
    /** Null if the student never submitted this problem. */
    submitted: z
      .object({
        lang: z.string().regex(/^[a-z0-9+#]{1,20}$/),
        code: z.string().max(MAX_CODE).overwrite((s) => s.replace(UNSAVEABLE, '\uFFFD')),
      })
      .nullable(),
    passed: z.number().int().nonnegative(),
    total: z.number().int().positive().max(1000),
  })
  .refine((p) => p.passed <= p.total, { path: ['passed'], message: 'can’t be more than the total' })
  .refine((p) => p.submitted !== null || p.passed === 0, { path: ['passed'], message: 'must be 0 if nothing was submitted' })
export type RoundProblem = z.infer<typeof roundProblem>

/** A finished coding round. It was judged in the browser, so this is only what the student says happened. */
export const roundSubmission = z.object({
  /** The challenge's id in a challenge. Alone, one the browser makes up, so sending it twice saves it once. */
  id: uuid,
  inChallenge: z.boolean(),
  paperId: slug,
  title: typedText.min(1).max(120),
  role: roleId,
  minutes: z.number().int().positive().max(600),
  durationSecs: z.number().int().nonnegative().max(86_400),
  /** When the clock stopped. The judge may have been down then, so this can be days ago. Now if left out. */
  finishedAt: isoTime.optional(),
  problems: z.array(roundProblem).min(1).max(5),
})
export type RoundSubmission = z.infer<typeof roundSubmission>

export const savedRound = z.object({ challenge: challenge.nullable() })
export type SavedRound = z.infer<typeof savedRound>

export const attemptSummary = z.object({
  /** For a challenge it is the challenge's id. */
  id: uuid,
  kind: z.enum(['mcq', 'coding']),
  paperId: z.string(),
  /** The title, role and minutes are null for a challenge finished before attempts were saved, if the server can't name its paper. */
  title: z.string().nullable(),
  role: roleId.nullable(),
  minutes: z.number().int().nullable(),
  /** Questions right, or test cases passed. */
  score: z.number().int(),
  total: z.number().int(),
  durationSecs: z.number().int(),
  finishedAt: isoTime,
  /** Who the challenge was with, or null if it was taken alone or that account is gone. */
  opponent: z.string().nullable(),
  /** False if we have only the score. */
  saved: z.boolean(),
})
export type AttemptSummary = z.infer<typeof attemptSummary>

export const reviewedQuestion = examReview.partial({ picked: true })
export type ReviewedQuestion = z.infer<typeof reviewedQuestion>

export const attempt = attemptSummary.extend({
  /**
   * Null `picked` means left blank. If `saved` is false the questions were worked out again, so `picked` is
   * missing, and the list is empty if the paper has changed since.
   */
  questions: z.array(reviewedQuestion),
  /** Empty for a multiple-choice paper, and if `saved` is false. */
  problems: z.array(roundProblem),
})
export type Attempt = z.infer<typeof attempt>
