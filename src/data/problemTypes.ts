import type { RoleId } from './roles'
import type { BankSource, BankDifficulty } from './questionBank'
import type { Case, Signature, Lang } from '@/lib/harness'

// Every statement is in our own words, and `origin` names the published problem it is modelled on. Run
// checks the visible cases and Submit checks all of them.

export type { Lang } from '@/lib/harness'
export { LANGS } from '@/lib/harness'

export type CodingProblem = {
  id: string
  title: string
  difficulty: BankDifficulty
  topics: string[]
  roles: RoleId[]
  /** Paragraphs, with the markup that `Inline` in `Statement.tsx` reads. */
  statement: string[]
  constraints: string[]
  /** What the student implements, and what the judge calls. */
  signature: Signature
  cases: Case[]
  /** A language left out gets a starter made from the signature. */
  starter: Partial<Record<Lang, string>>
  /** The published problem this one is modelled on. */
  origin: { source: BankSource; title: string; url: string }
  /** Shown one at a time, when asked for. */
  hints: string[]
}
