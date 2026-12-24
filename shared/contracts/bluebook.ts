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
