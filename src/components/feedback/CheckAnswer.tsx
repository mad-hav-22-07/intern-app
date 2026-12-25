import { useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { MAX_ANSWER } from '@shared/contracts/feedback'
import { ActionError } from '@/components/friends/Status'
import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Page'
import type { useFeedback } from '@/hooks/useFeedback'

/** Shorter than one line of reasoning. Checking it would only use up one of the day's checks. */
const MIN_ANSWER = 40

function whyNot(answer: string): string | null {
  const { length } = answer.trim()
  if (!length) return 'Nothing is written yet. Write your answer above, then press Check my answer.'
  if (length < MIN_ANSWER) return 'This is too short to check. Write how you get to your answer, not only the answer.'
  if (length > MAX_ANSWER) {
    return `Your answer has ${length.toLocaleString('en-IN')} characters, and we can check up to ${MAX_ANSWER.toLocaleString('en-IN')}. Shorten it, then press Check my answer.`
  }
  return null
}

const checksLeft = (n: number) => `${n === 1 ? '1 check' : `${n} checks`} left today`

/** What stands under the answer: the button, what is happening, and where the answer goes. */
export function CheckAnswer({
  answer,
  feedback: { status, error, retry, canCheck, checking, failure, checked },
  upToDate,
  isNext,
  noteId,
  onCheck,
  onRefuse,
  onRead,
}: {
  answer: string
  feedback: ReturnType<typeof useFeedback>
  /** The feedback is about the answer as it is now. */
  upToDate: boolean
  /** Whether checking is the next thing to do on the page. */
  isNext: boolean
  noteId: string
  onCheck: () => void
  /** Called instead when there is nothing to check yet. */
  onRefuse: () => void
  onRead: () => void
}) {
  /** The answer as it was when the button was pressed for nothing. Typing on takes the message away. */
  const [refused, setRefused] = useState<string | null>(null)
  const problem = refused === answer ? whyNot(answer) : null

  const press = () => {
    if (checking) return
    if (upToDate) return onRead()
    if (!whyNot(answer)) return onCheck()
    setRefused(answer)
    onRefuse()
  }

  const isOver = status?.on && status.checksLeftToday === 0
  const isReady = upToDate && !checking
  const [button, line] = checking
    ? ['Checking', 'This can take half a minute. Carry on, but don’t reload the page.']
    : isReady
      ? ['Read the feedback', `It’s ready.${canCheck ? ' To check again, change your answer first.' : ''}`]
      : [checked ? 'Check my answer again' : 'Check my answer', status && checksLeft(status.checksLeftToday)]

  return (
    <div className="mt-3 space-y-2.5">
      {!status && !error && <Skeleton className="h-10 w-full" />}
      {(canCheck || checking || isReady) && (
        <div className="flex items-center gap-3">
          <Button
            variant={isNext ? 'primary' : 'secondary'}
            aria-disabled={checking}
            aria-describedby={noteId}
            onClick={press}
          >
            {checking && <LoaderCircle className="size-4 animate-spin" />}
            {button}
          </Button>
          <p role="status" className="text-xs text-muted">{line}</p>
        </div>
      )}
      <ActionError message={problem ?? (isOver || isReady ? null : (failure?.message ?? null))} />
      {isOver && !checking && (
        <p className="text-sm">You’ve had all of today’s answers checked. You get more after midnight.</p>
      )}
      {error && !status && (
        <div role="alert" className="flex items-center justify-between gap-4 text-sm">
          <p>Answers can’t be checked right now. {error}</p>
          <Button size="sm" onClick={retry}>Try again</Button>
        </div>
      )}
      <p id={noteId} className="text-xs text-muted">
        Saved only in this browser as you type.{' '}
        {status?.on &&
          'Check my answer sends it to Claude, an AI model made by Anthropic, without your name. We keep neither your answer nor the feedback.'}
        {status && !status.on &&
          'Checking answers isn’t switched on yet, so yours isn’t sent to us. Compare it with our worked solution at the end.'}
      </p>
    </div>
  )
}
