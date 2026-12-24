import { MAX_CODE, type RoundSubmission } from '@shared/contracts/attempts'
import type { Challenge } from '@shared/contracts/friends'
import { PROBLEM_MAP, type CodingProblem, type CodingRound } from '@/data/coding'
import type { Marks } from './marks'

/** All the report needs, so a round can be opened, judged and sent long after its clock stopped. */
export type EndedRound = Marks & {
  /** The challenge's id in a challenge. */
  id: string
  round: CodingRound
  challenge?: Challenge
  startedAt: number
  endedAt: number
  durationSecs: number
  tabSwitches: number
  fullscreenExits: number
  blockedPastes: number
}

export const problemsOf = (round: CodingRound) =>
  round.problemIds.map((id) => PROBLEM_MAP[id]).filter(Boolean) as CodingProblem[]

export const isJudged = (ended: EndedRound) => Object.keys(ended.unjudged).length === 0

export function submissionOf({ id, round, challenge, endedAt, durationSecs, subs }: EndedRound): RoundSubmission {
  return {
    id,
    inChallenge: challenge !== undefined,
    paperId: round.id,
    title: round.title,
    role: round.role,
    minutes: round.minutes,
    durationSecs,
    finishedAt: new Date(endedAt).toISOString(),
    problems: problemsOf(round).map((p) => {
      const sub = subs[p.id]
      return {
        problemId: p.id,
        title: p.title,
        submitted: sub ? { lang: sub.attempt.lang, code: sub.attempt.code.slice(0, MAX_CODE) } : null,
        passed: sub?.passed ?? 0,
        total: sub?.total ?? p.cases.length,
      }
    }),
  }
}

// Only this browser can judge a round, so it keeps each one until the server has it. By student, for a shared laptop.
const keyOf = (rollNo: string, id: string) => `ipd.round.${rollNo}.${id}`

export const keepRound = (rollNo: string, ended: EndedRound) =>
  localStorage.setItem(keyOf(rollNo, ended.id), JSON.stringify(ended))

export const forgetRound = (rollNo: string, id: string) => localStorage.removeItem(keyOf(rollNo, id))

export const keptRound = (rollNo: string, id: string): EndedRound | null =>
  JSON.parse(localStorage.getItem(keyOf(rollNo, id)) ?? 'null')

/** Latest first. */
export const keptRounds = (rollNo: string): EndedRound[] =>
  Object.keys(localStorage)
    .filter((key) => key.startsWith(keyOf(rollNo, '')))
    .map((key): EndedRound => JSON.parse(localStorage.getItem(key)!))
    .sort((a, b) => b.endedAt - a.endedAt)
