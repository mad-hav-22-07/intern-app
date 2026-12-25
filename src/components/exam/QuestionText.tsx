import type { ExamQuestion } from '@shared/contracts/exams'
import { Sideways } from '@/components/ui/Sideways'

export function QuestionText({ question: { text, code } }: { question: ExamQuestion }) {
  return (
    <>
      <p className="whitespace-pre-line leading-relaxed">{text}</p>
      {code && (
        <Sideways className="mt-3 overflow-x-auto rounded-lg border border-line bg-surface-2 px-3 py-2">
          <pre className="w-max font-mono text-2xs leading-5">{code}</pre>
        </Sideways>
      )}
    </>
  )
}
