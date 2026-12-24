import type { RunReport } from '@/lib/judge'
import { score, type Attempt } from './ProblemPanel'

export type Submission = {
  attempt: Attempt
  passed: number
  total: number
  solved: boolean
  /** Total microseconds inside the student's function across all cases. */
  us: number
}

/** By problem id. */
export type Marks = {
  subs: Record<string, Submission>
  /** The latest submission of each problem that the judge hasn't answered for. */
  unjudged: Record<string, Attempt>
}

/** A problem already solved needs no other answer. */
export const awaitJudge = (marks: Marks, id: string, attempt: Attempt): Marks =>
  marks.subs[id]?.solved ? marks : { ...marks, unjudged: { ...marks.unjudged, [id]: attempt } }

/** Keeps the best submission of each problem, and the newer of two equal ones. */
export function mark(marks: Marks, id: string, report: RunReport, attempt: Attempt): Marks {
  if (report.judgeDown) return awaitJudge(marks, id, attempt)
  const { passed, total } = score(report)
  const us = report.cases.reduce((n, c) => n + c.us, 0)
  const { [id]: _, ...unjudged } = marks.unjudged
  if ((marks.subs[id]?.passed ?? 0) > passed) return { subs: marks.subs, unjudged }
  return { subs: { ...marks.subs, [id]: { attempt, passed, total, solved: passed === total, us } }, unjudged }
}
