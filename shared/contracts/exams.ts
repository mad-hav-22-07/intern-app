import { z } from 'zod'
import { roleId, uuid } from './common'
import { challenge } from './friends'

export const examPaper = z.object({
  id: z.string(),
  title: z.string(),
  role: roleId,
  minutes: z.number().int(),
  questionCount: z.number().int(),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']),
})
export type ExamPaper = z.infer<typeof examPaper>

export const examQuestion = z.object({
  text: z.string(),
  code: z.string().optional(),
  options: z.array(z.string()),
})
export type ExamQuestion = z.infer<typeof examQuestion>

export const examStart = z.object({ challengeId: uuid.optional() })

/** The paper without its answers. Send `seed` and `version` back with the answers. */
export const startedExam = z.object({
  /** Picks the questions. In a challenge it is the challenge id, and the server doesn't rely on it. */
  seed: uuid,
  /** Changes if the questions behind the seed do. */
  version: z.string(),
  questions: z.array(examQuestion),
})
export type StartedExam = z.infer<typeof startedExam>

export const examSubmission = z.object({
  seed: uuid,
  version: z.string().max(64),
  /** The option picked for each question in order, or null if left blank. */
  answers: z.array(z.number().int().min(0).max(3).nullable()).max(200),
  durationSecs: z.number().int().nonnegative().max(86_400),
  challengeId: uuid.optional(),
})
export type ExamSubmission = z.infer<typeof examSubmission>

export const examReview = examQuestion.extend({
  /** Null if left blank. */
  picked: z.number().int().nullable(),
  answer: z.number().int(),
  explain: z.string(),
})
export type ExamReview = z.infer<typeof examReview>

export const examResult = z.object({
  score: z.number().int(),
  total: z.number().int(),
  durationSecs: z.number().int(),
  review: z.array(examReview),
  challenge: challenge.nullable(),
})
export type ExamResult = z.infer<typeof examResult>
