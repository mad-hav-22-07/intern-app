import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { SqlSolverPane, SqlStatement, useSqlSolver } from '@/components/exam/SqlSolver'
import { ProblemShell } from '@/components/layout/ProblemShell'
import { NoProblem } from '@/components/study/NoProblem'
import { useApp } from '@/context/AppContext'
import { useRole } from '@/context/useRole'
import { SQL_PROBLEM_MAP } from '@/data/sql'
import { linksAround } from '@/lib/practiceTopics'

export default function PracticeSqlProblem() {
  const { problemId } = useParams()
  const { profile, done, toggleDone } = useApp()
  const { role } = useRole()
  const [justSolved, setJustSolved] = useState<string | null>(null)

  const solver = useSqlSolver((p) => {
    setJustSolved(p.id)
    // toggleDone also counts toward today, so solving again must not call it.
    if (!done.includes(p.id)) toggleDone(p.id)
  }, profile.rollNo)

  const problem = problemId ? SQL_PROBLEM_MAP[problemId] : undefined
  if (!problem) return <main className="px-12 py-10 max-lg:px-(--edge)"><NoProblem /></main>

  return (
    <ProblemShell
      title={problem.title}
      {...linksAround(problem.id, role?.id)}
      origin={problem.origin}
      solved={done.includes(problem.id)}
      justSolved={justSolved === problem.id}
      onDismiss={() => setJustSolved(null)}
      statement={<SqlStatement key={problem.id} problem={problem} className="border-line lg:border-r" />}
      solver={<SqlSolverPane problem={problem} solver={solver} className="flex" />}
    />
  )
}
