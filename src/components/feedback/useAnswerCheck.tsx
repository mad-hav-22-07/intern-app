import { useRef, type ComponentProps } from 'react'
import { useFeedback } from '@/hooks/useFeedback'
import { useNoInterruptions } from '@/lib/onClock'
import { AnswerBox, type AnswerBoxHandle } from './AnswerBox'
import { CaseFeedback } from './CaseFeedback'
import { CheckAnswer } from './CheckAnswer'
import { marksIn } from './marks'

/** The answer box with its check, and the feedback, for each page to put where it has room. */
export function useAnswerCheck({
  caseId,
  savedAs,
  answer,
  solutionOpen,
  ...box
}: {
  caseId: string
  savedAs?: string
  answer: string
  solutionOpen: boolean
} & Omit<ComponentProps<'textarea'>, 'value' | 'ref'>) {
  const feedback = useFeedback(caseId, savedAs)
  const { checked, checking, canCheck } = feedback
  useNoInterruptions(checking)
  const upToDate = checked?.answer.trim() === answer.trim()
  const marks = marksIn(answer, checked?.feedback.problems.map(({ quote }) => quote) ?? [])
  /** Only one button on the page stands out: checking the answer first, then going on. */
  const checkIsNext = canCheck && !checking && !upToDate && !solutionOpen
  const answerBox = useRef<AnswerBoxHandle>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  return {
    checkIsNext,
    answerBox: (
      <>
        <AnswerBox ref={answerBox} value={answer} marks={marks} aria-describedby="answer-note" {...box} />
        <CheckAnswer
          answer={answer}
          feedback={feedback}
          upToDate={upToDate}
          isNext={checkIsNext}
          noteId="answer-note"
          onCheck={() => feedback.check(answer, solutionOpen)}
          onRefuse={() => answerBox.current?.focus()}
          onRead={() => {
            heading.current?.focus({ preventScroll: true })
            heading.current?.scrollIntoView()
          }}
        />
      </>
    ),
    feedback: checked && (
      <CaseFeedback
        feedback={checked.feedback}
        isOld={!upToDate}
        canFind={(n) => marks.some((mark) => mark.n === n)}
        onFind={(n) => answerBox.current?.select(marks.find((mark) => mark.n === n)!)}
        heading={heading}
      />
    ),
  }
}
