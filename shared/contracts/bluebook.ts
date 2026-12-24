import { z } from 'zod'
import { roleId } from './common'

export const BLUEBOOK_EDITIONS = ['2024-25', '2025-26', 'IDDD 2026-27'] as const
export const edition = z.enum(BLUEBOOK_EDITIONS)
export type BlueBookEdition = z.infer<typeof edition>

/** An absent field stays absent on screen. Never turn it into a zero or a guess. */
export const company = z.object({
  id: z.string(),
  name: z.string(),
  profile: roleId,
  role: z.string(),
  edition,
  day: z.string().optional(),
  stipend: z.string().optional(),
  ctc: z.string().optional(),
  location: z.string().optional(),
  depts: z.array(z.string()),
  allBranches: z.boolean().optional(),
  cgpaCutoff: z.string().optional(),
  applied: z.number().optional(),
  shortlisted: z.number().optional(),
  offers: z.number().optional(),
  rounds: z.array(z.string()),
  jd: z.string(),
  feedback: z.array(z.string()),
  prepareTopics: z.array(z.string()).optional(),
})
export type Company = z.infer<typeof company>

export const askInput = z.object({
  question: z.string().trim().min(5).max(400),
  profile: roleId.optional(),
  edition: edition.optional(),
})
export type AskInput = z.infer<typeof askInput>

export const askSource = z.object({
  companyId: z.string(),
  name: z.string(),
  role: z.string(),
  edition,
  excerpt: z.string(),
})
export type AskSource = z.infer<typeof askSource>

export const askAnswer = z.object({
  /**
   * `ai`: written from the sources. `computed`: worked out from every entry, without AI.
   * `search`: only the closest entries, because AI is off, failed, or over the daily limit.
   */
  mode: z.enum(['ai', 'computed', 'search']),
  /** Null in `search` mode. */
  answer: z.string().nullable(),
  sources: z.array(askSource),
  /** How many more answers this student can get from AI today. */
  questionsLeftToday: z.number().int(),
})
export type AskAnswer = z.infer<typeof askAnswer>
