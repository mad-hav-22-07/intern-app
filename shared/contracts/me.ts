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

/** Email, roll number and admin status come from the login and can't be edited. */
export const profileUpdate = z
  .object({
    name: z.string().trim().min(2).max(80),
    branch: z.string().trim().max(80),
    year: z.string().trim().max(20),
    cgpa: z.string().trim().max(5),
    targetRoles: z.array(roleId).max(7),
  })
  .partial()
export type ProfileUpdate = z.infer<typeof profileUpdate>

export const ITEM_KINDS = ['resource', 'competition', 'daily', 'problem'] as const
export const itemKind = z.enum(ITEM_KINDS)
export type ItemKind = z.infer<typeof itemKind>

export const ACTIVITY_KINDS = [
  'resource',
  'competition',
  'forum',
  'mock-interview',
  'mock-exam',
  'daily',
  'manual',
] as const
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

/**
 * Tick or clear items. `log` counts the change toward today's activity; bulk
 * "mark all" actions send false, because they record old work.
 */
export const itemsUpdate = z.object({
  kind: itemKind,
  ids: z.array(z.string().min(1).max(120)).min(1).max(1200),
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
  items: z.partialRecord(itemKind, z.array(z.string().min(1).max(120)).max(1500)),
})
