import { CODING_ROUNDS, type CodingRound } from '@/data/coding'
import { EXAM_TEMPLATES, toRound } from '@/data/examTemplates'
import { EXAMS, type Exam } from '@/data/exams'
import type { ChallengeResult } from '@shared/contracts/friends'

export type Paper = { kind: 'mcq'; exam: Exam } | { kind: 'coding'; round: CodingRound }

export const ROUNDS = [...EXAM_TEMPLATES.map(toRound), ...CODING_ROUNDS]

/** Undefined for a paper that has since been taken off the site. */
export function findPaper(id: string): Paper | undefined {
  const exam = EXAMS.find((e) => e.id === id)
  if (exam) return { kind: 'mcq', exam }
  const round = ROUNDS.find((r) => r.id === id)
  return round && { kind: 'coding', round }
}

export function paperTitle(id: string): string {
  const paper = findPaper(id)
  if (!paper) return 'A paper no longer on the site'
  return paper.kind === 'mcq' ? paper.exam.title : paper.round.title
}

/** "12m 30s" */
export const duration = (secs: number) => `${Math.floor(secs / 60)}m ${secs % 60}s`

/** "4/5 questions in 12m 30s", or test cases passed for a coding round. */
export function scoreLine(examId: string, { score, total, durationSecs }: ChallengeResult): string {
  const unit = findPaper(examId)?.kind === 'coding' ? 'test cases' : 'questions'
  return `${score}/${total} ${unit} in ${duration(durationSecs)}`
}
