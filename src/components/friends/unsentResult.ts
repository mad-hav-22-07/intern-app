import type { ChallengeResult } from '@shared/contracts/friends'

// Keyed by student too, so a shared laptop can't send one person's score as another's.
const key = (rollNo: string, challengeId: string) => `ipd.unsent-result.${rollNo}.${challengeId}`

export function keepResult(rollNo: string, challengeId: string, result: ChallengeResult) {
  localStorage.setItem(key(rollNo, challengeId), JSON.stringify(result))
}

export function forgetResult(rollNo: string, challengeId: string) {
  localStorage.removeItem(key(rollNo, challengeId))
}

export function unsentResult(rollNo: string, challengeId: string): ChallengeResult | null {
  return JSON.parse(localStorage.getItem(key(rollNo, challengeId)) ?? 'null')
}
