import type { ExamQuestion } from '@shared/contracts/exams'

export function QuestionText({ question: { text, code } }: { question: ExamQuestion }) {
  return (
    <>
      <p className="whitespace-pre-line leading-relaxed">{text}</p>
      {code && (
        <pre className="mt-3 overflow-x-auto rounded-lg border border-line bg-surface-2 px-3 py-2 font-mono text-[12px] leading-5">
          {code}
        </pre>
      )}
    </>
  )
}
