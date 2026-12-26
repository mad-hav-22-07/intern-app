import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { ProblemStatement, SolverPane, score, useSolver } from '@/components/exam/ProblemPanel'
import { useDrafts } from '@/components/exam/useDrafts'
import { ProblemShell } from '@/components/layout/ProblemShell'
import { NoProblemAlone } from '@/components/study/NoProblem'
import { useApp } from '@/context/AppContext'
import { useRole } from '@/context/useRole'
import { PROBLEM_MAP } from '@/data/coding'
import { linksAround } from '@/lib/practiceTopics'

export default function PracticeProblem() {
  const { problemId } = useParams()
  const { profile, done, toggleDone } = useApp()
  const { role } = useRole()
  const [justSolved, setJustSolved] = useState<string | null>(null)

  const solver = useSolver((p, report) => {
    const { passed, total } = score(report)
    if (passed !== total) return
    setJustSolved(p.id)
    // toggleDone also counts toward today, so solving again must not call it.
    if (!done.includes(p.id)) toggleDone(p.id)
  }, profile.rollNo, useDrafts(profile.rollNo))

  const problem = problemId ? PROBLEM_MAP[problemId] : undefined
  if (!problem) return <NoProblemAlone />

  return (
    <ProblemShell
      title={problem.title}
      {...linksAround(problem.id, role?.id)}
      origin={problem.origin}
      solved={done.includes(problem.id)}
      justSolved={justSolved === problem.id}
      onDismiss={() => setJustSolved(null)}
      statement={<ProblemStatement key={problem.id} problem={problem} className="border-line lg:border-r" />}
      solver={<SolverPane problem={problem} solver={solver} className="flex" />}
    />
  )
}
