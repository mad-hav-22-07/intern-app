import { QUESTION_BANK, type BankItem } from '@/data/questionBank'
import type { RoleId } from '@/data/roles'
import { dayNumber } from '@/lib/daily'

const RELATED = 4

/**
 * A few more questions for the same role. Changes daily, like the challenge. Not in `daily.ts`, because the
 * dashboard uses that one and would download the whole question bank with it.
 */
export function relatedPractice(role: RoleId): BankItem[] {
  const pool = QUESTION_BANK.filter((q) => q.roles.includes(role))
  const start = dayNumber() * RELATED
  return Array.from({ length: Math.min(RELATED, pool.length) }, (_, i) => pool[(start + i) % pool.length])
}
