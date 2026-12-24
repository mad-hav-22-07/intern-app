import { useCallback, useState } from 'react'
import { useParams } from 'react-router-dom'
import { SqlSolverPane, SqlStatement, useSqlSolver } from '@/components/exam/SqlSolver'
import { ProblemShell } from '@/components/layout/ProblemShell'
import { useApp } from '@/context/AppContext'
import { SQL_PROBLEMS, SQL_PROBLEM_MAP, type SqlProblem } from '@/data/sql'
import type { SqlCheck } from '@/lib/sqlJudge'
import NotFound from './NotFound'

const hrefOf = (problem?: SqlProblem) => problem && `/practice/sql/${problem.id}`

export default function PracticeSqlProblem() {
  const { problemId } = useParams()
  const { done, toggleDone } = useApp()
  const [justSolved, setJustSolved] = useState<string | null>(null)

  const onSubmitted = useCallback(
    (p: SqlProblem, check: SqlCheck) => {
      if (!check.solved) return
      setJustSolved(p.id)
      // toggleDone also counts toward today, so solving again must not call it.
      if (!done.includes(p.id)) toggleDone(p.id)
    },
    [done, toggleDone],
  )
  const solver = useSqlSolver(onSubmitted)

  const problem = problemId ? SQL_PROBLEM_MAP[problemId] : undefined
  if (!problem) return <NotFound />
  const index = SQL_PROBLEMS.indexOf(problem)

  return (
    <ProblemShell
      title={problem.title}
      listHref="/practice?type=sql"
      previousHref={hrefOf(SQL_PROBLEMS[index - 1])}
      nextHref={hrefOf(SQL_PROBLEMS[index + 1])}
      origin={problem.origin}
      solved={done.includes(problem.id)}
      justSolved={justSolved === problem.id}
      onDismiss={() => setJustSolved(null)}
      statement={<SqlStatement key={problem.id} problem={problem} className="border-r border-line" />}
      solver={<SqlSolverPane problem={problem} solver={solver} className="flex" />}
    />
  )
}
