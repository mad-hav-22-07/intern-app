import type { ExamPaper } from '@shared/contracts/exams'
import type { ChallengeResult } from '@shared/contracts/friends'
import { CODING_ROUNDS, type CodingRound } from '@/data/coding'
import { EXAM_TEMPLATES, toRound } from '@/data/examTemplates'

export type Paper = { kind: 'mcq'; exam: ExamPaper } | { kind: 'coding'; round: CodingRound }

export const ROUNDS = [...EXAM_TEMPLATES.map(toRound), ...CODING_ROUNDS]
const findRound = (id: string) => ROUNDS.find((r) => r.id === id)

/** Undefined for a paper that has since been taken off the site. */
export function findPaper(exams: ExamPaper[], id: string): Paper | undefined {
  const exam = exams.find((e) => e.id === id)
  if (exam) return { kind: 'mcq', exam }
  const round = findRound(id)
  return round && { kind: 'coding', round }
}

export function titleOf(paper: Paper | undefined) {
  if (!paper) return 'A paper no longer on the site'
  return paper.kind === 'mcq' ? paper.exam.title : paper.round.title
}

export const minutesOf = (paper: Paper) => (paper.kind === 'mcq' ? paper.exam : paper.round).minutes

/** "12m 30s" */
export const duration = (secs: number) => `${Math.floor(secs / 60)}m ${secs % 60}s`

/** "4/5 questions in 12m 30s", or test cases passed for a coding round. */
export function scoreLine(examId: string, { score, total, durationSecs }: ChallengeResult): string {
  return `${score}/${total} ${findRound(examId) ? 'test cases' : 'questions'} in ${duration(durationSecs)}`
}
