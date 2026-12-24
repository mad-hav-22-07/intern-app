import { z } from 'zod'
import { dayKey, roleId, uuid } from './common'

export const profile = z.object({
  id: uuid,
  email: z.email(),
  rollNo: z.string(),
  name: z.string(),
  branch: z.string(),
  year: z.string(),
  cgpa: z.string(),
  targetRoles: z.array(roleId),
  isAdmin: z.boolean(),
})
export type Profile = z.infer<typeof profile>

/** One line of typed text. Postgres refuses some control characters, so none are allowed. */
const line = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .regex(/^\P{Cc}*$/u, 'Remove the hidden characters and try again.')

/** Email, roll number and admin status come from the login and can't be edited. */
export const profileUpdate = z
  .object({
    name: line(80).min(2, 'Enter your full name.'),
    branch: line(80),
    year: line(20),
    cgpa: z
      .string()
      .trim()
      .regex(/^((10(\.0{1,2})?)|(\d(\.\d{1,2})?))?$/, 'Enter a CGPA from 0 to 10, like 8.74.'),
    targetRoles: z.array(roleId).max(7),
  })
  .partial()
export type ProfileUpdate = z.infer<typeof profileUpdate>

export const ITEM_KINDS = ['resource', 'competition', 'daily', 'problem'] as const
export const itemKind = z.enum(ITEM_KINDS)
export type ItemKind = z.infer<typeof itemKind>

/** Work that isn't an item. Ticking an item counts by itself, through `PUT /me/items`. */
export const ACTIVITY_KINDS = ['forum', 'mock-interview', 'mock-exam', 'manual'] as const
export const activityKind = z.enum(ACTIVITY_KINDS)
export type ActivityKind = z.infer<typeof activityKind>

export const activity = z.record(dayKey, z.number().int().nonnegative())
export type Activity = z.infer<typeof activity>

export const me = z.object({
  profile,
  items: z.record(itemKind, z.array(z.string())),
  activity,
  dailyGoal: z.number().int(),
  /** Today in India, decided by the server. */
  today: dayKey,
})
export type Me = z.infer<typeof me>

export const settingsUpdate = z.object({ dailyGoal: z.number().int().min(1).max(20) })

const itemId = z.string().min(1).max(120).regex(/^\P{Cc}+$/u)

/**
 * Tick or clear items. `log` counts new ticks toward today; bulk "mark all" sends false, because it
 * records old work. Clearing always takes back whatever those items added today.
 */
export const itemsUpdate = z.object({
  kind: itemKind,
  ids: z.array(itemId).min(1).max(1200),
  done: z.boolean(),
  log: z.boolean(),
})
export type ItemsUpdate = z.infer<typeof itemsUpdate>

export const activityLog = z.object({ kind: activityKind })

/** What every write that can move the streak returns. */
export const todayCount = z.object({ today: dayKey, count: z.number().int().nonnegative() })
export type TodayCount = z.infer<typeof todayCount>

/** One-time copy of what the student had saved in the browser before accounts. */
export const browserImport = z.object({
  items: z.partialRecord(itemKind, z.array(itemId).max(1500)),
})
