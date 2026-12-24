import { useCallback, useState } from 'react'
import { useParams } from 'react-router-dom'
import { ProblemStatement, SolverPane, score, useSolver } from '@/components/exam/ProblemPanel'
import { ProblemShell } from '@/components/layout/ProblemShell'
import { useApp } from '@/context/AppContext'
import { CODING_PROBLEMS, PROBLEM_MAP, type CodingProblem } from '@/data/coding'
import type { RunReport } from '@/lib/judge'
import NotFound from './NotFound'

const hrefOf = (problem?: CodingProblem) => problem && `/practice/${problem.id}`

export default function PracticeProblem() {
  const { problemId } = useParams()
  const { done, toggleDone } = useApp()
  const [justSolved, setJustSolved] = useState<string | null>(null)

  const onSubmitted = useCallback(
    (p: CodingProblem, report: RunReport) => {
      const { passed, total } = score(report)
      if (total === 0 || passed !== total) return
      setJustSolved(p.id)
      // toggleDone also counts toward today, so solving again must not call it.
      if (!done.includes(p.id)) toggleDone(p.id)
    },
    [done, toggleDone],
  )
  const solver = useSolver(onSubmitted)

  const problem = problemId ? PROBLEM_MAP[problemId] : undefined
  if (!problem) return <NotFound />
  const index = CODING_PROBLEMS.indexOf(problem)

  return (
    <ProblemShell
      title={problem.title}
      listHref="/practice"
      previousHref={hrefOf(CODING_PROBLEMS[index - 1])}
      nextHref={hrefOf(CODING_PROBLEMS[index + 1])}
      origin={problem.origin}
      solved={done.includes(problem.id)}
      justSolved={justSolved === problem.id}
      onDismiss={() => setJustSolved(null)}
      statement={<ProblemStatement key={problem.id} problem={problem} className="border-r border-line" />}
      solver={<SolverPane problem={problem} solver={solver} className="flex" />}
    />
  )
}
