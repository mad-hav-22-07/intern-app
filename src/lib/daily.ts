import { DAILY, type DailyItem } from '@/data/daily'
import type { RoleId } from '@/data/roles'
import { todayKey } from '@/lib/streak'

const DAY_MS = 86_400_000

/** Midnight in India at the start of today. */
const startOfToday = () => Date.parse(`${todayKey()}T00:00:00+05:30`)

/** Everyone gets the same question on the same day, so it has to come from the date alone. */
export const dayNumber = () => Math.floor(startOfToday() / DAY_MS)

/** Today's item for a role, or null if that role has no bank yet. */
export function dailyFor(role: RoleId): DailyItem | null {
  const bank = DAILY[role]
  if (!bank?.length) return null
  // Offset by role so two profiles don't sit on the same index every day.
  return bank[(dayNumber() + role.charCodeAt(0)) % bank.length]
}

/** What a solve is saved under. The day is in it because the bank repeats. */
export function solveKey(role: RoleId): string {
  return `${role}:${dayNumber()}`
}

/** Time left until the next challenge. */
export function msUntilTomorrow(): number {
  return startOfToday() + DAY_MS - Date.now()
}
