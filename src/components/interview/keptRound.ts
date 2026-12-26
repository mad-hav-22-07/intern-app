import type { Round } from '@/data/interviews'

const DAY_MS = 86_400_000

/** A round with the fixed questions that isn't over. A phone drops a page it needs the memory of, and the answers with it. */
export type KeptRound = {
  /** The one the questions of a project round were drawn for. */
  role?: string
  round: Round
  startedAt: number
  answers: { question: string; answer: string }[]
  draft: string
}

const key = (rollNo: string, roundId: string) => `ipd.fixed.${rollNo}.${roundId}`

/** Not one from days ago: by then the student wants to start again. */
export function keptRound(rollNo: string, roundId: string): KeptRound | null {
  const kept: KeptRound | null = JSON.parse(localStorage.getItem(key(rollNo, roundId)) ?? 'null')
  return kept && Date.now() - kept.startedAt < DAY_MS ? kept : null
}

export const keepRound = (rollNo: string, kept: KeptRound) =>
  localStorage.setItem(key(rollNo, kept.round.id), JSON.stringify(kept))

export const forgetRound = (rollNo: string, roundId: string) => localStorage.removeItem(key(rollNo, roundId))
