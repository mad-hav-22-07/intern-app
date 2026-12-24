import { DAILY, type DailyItem } from '@/data/daily'
import { QUESTION_BANK, type BankItem } from '@/data/questionBank'
import type { RoleId } from '@/data/roles'
import { todayKey } from '@/lib/streak'

const DAY_MS = 86_400_000
const RELATED = 4

/** Midnight in India at the start of today. */
const startOfToday = () => Date.parse(`${todayKey()}T00:00:00+05:30`)

/** Everyone gets the same question on the same day, so it has to come from the date alone. */
const dayNumber = () => Math.floor(startOfToday() / DAY_MS)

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

/** A few more questions for the same role. Changes daily, like the challenge. */
export function relatedPractice(role: RoleId): BankItem[] {
  const pool = QUESTION_BANK.filter((q) => q.roles.includes(role))
  const start = dayNumber() * RELATED
  return Array.from({ length: Math.min(RELATED, pool.length) }, (_, i) => pool[(start + i) % pool.length])
}

/** Time left until the next challenge. */
export function msUntilTomorrow(): number {
  return startOfToday() + DAY_MS - Date.now()
}
