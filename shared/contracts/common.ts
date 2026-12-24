import { z } from 'zod'

export const ROLE_IDS = ['sde', 'quant', 'consult', 'finance', 'aiml', 'fmcg', 'core'] as const
export const roleId = z.enum(ROLE_IDS)
export type RoleId = z.infer<typeof roleId>

export const uuid = z.uuid()
export const isoTime = z.iso.datetime({ offset: true })

/** A calendar day in India, `YYYY-MM-DD`. */
export const dayKey = z.iso.date()

export const apiError = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
})
export type ApiErrorBody = z.infer<typeof apiError>

/** Another student, as anyone signed in may see them. Never add email or CGPA here. */
export const person = z.object({
  id: uuid,
  name: z.string(),
  rollNo: z.string(),
  branch: z.string(),
  targetRoles: z.array(roleId),
})
export type Person = z.infer<typeof person>
