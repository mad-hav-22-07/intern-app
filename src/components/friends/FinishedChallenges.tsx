import type { ExamPaper } from '@shared/contracts/exams'
import type { Challenge } from '@shared/contracts/friends'
import { ChallengeTable } from './Challenges'
import { LoadError, RowSkeletons } from './Status'
import { useApi } from './useApi'

/** Loaded on demand, like the challenges tab. */
export default function FinishedChallenges({ challenges }: { challenges: Challenge[] }) {
  const { data: exams, error, reload } = useApi<ExamPaper[]>('/exams')
  if (!exams) return error ? <LoadError message={error} onRetry={reload} /> : <RowSkeletons rows={2} />
  return <ChallengeTable title="Finished challenges" rows={challenges} exams={exams} now={Date.now()} oneFriend />
}
