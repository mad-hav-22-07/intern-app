import { z } from 'zod'

export const ROLE_IDS = ['sde', 'quant', 'consult', 'finance', 'aiml', 'fmcg', 'core'] as const
export const roleId = z.enum(ROLE_IDS)
export type RoleId = z.infer<typeof roleId>

/**
 * `guid`, because Cognito's ids don't follow the version rules that `z.uuid()` checks. Lowercased, because
 * Postgres reads both cases as one id while our code compares them as text.
 */
export const uuid = z.guid().toLowerCase()
export const isoTime = z.iso.datetime({ offset: true })

/** A calendar day in India, `YYYY-MM-DD`. */
export const dayKey = z.iso.date()

/** These make what follows them read backwards, which can disguise a name or a title. */
const DIRECTION_OVERRIDES = /[\u202a-\u202e\u2066-\u2069]/g

/** Text a student typed or pasted. Postgres can't store a null character or half of an emoji. */
export const typedText = z
  .string()
  .overwrite((s) => s.replace(DIRECTION_OVERRIDES, ''))
  .trim()
  .refine((s) => !/[\0\p{Cs}]/u.test(s), 'Contains a character that cannot be saved. Remove it and try again.')

/** False for text made only of spaces and zero-width characters, which shows up as nothing. */
export const canBeSeen = (s: string) => /[^\s\p{Cc}\p{Default_Ignorable_Code_Point}\u2800]/u.test(s)

export const apiError = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
})
export type ApiErrorBody = z.infer<typeof apiError>

/** The code of the 503 that says nothing was done yet, because the database is still waking. The same request can be sent again. */
export const DATABASE_WAKING = 'database_waking'

/** Another student, as anyone signed in may see them. Never add email or CGPA here. */
export const person = z.object({
  id: uuid,
  name: z.string(),
  rollNo: z.string(),
  branch: z.string(),
  targetRoles: z.array(roleId),
})
export type Person = z.infer<typeof person>
