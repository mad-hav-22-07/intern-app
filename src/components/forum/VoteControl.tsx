import { useRef } from 'react'
import { ArrowBigDown, ArrowBigUp } from 'lucide-react'
import type { Vote } from '@shared/contracts/forum'
import { cn } from '@/lib/cn'

export function VoteControl({
  score,
  myVote,
  onVote,
}: {
  score: number
  myVote: Vote
  onVote: (value: 1 | -1) => Promise<void>
}) {
  // Two votes in flight could reach the server in the wrong order.
  const sending = useRef(false)
  const cast = async (value: 1 | -1) => {
    if (sending.current) return
    sending.current = true
    await onVote(value).finally(() => {
      sending.current = false
    })
  }

  return (
    <div className="flex items-center gap-0.5">
      <button
        type="button"
        onClick={() => void cast(1)}
        aria-label="Upvote"
        aria-pressed={myVote === 1}
        className={cn(
          'grid place-items-center rounded-md p-0.5 transition-colors duration-150 hover:bg-mark-soft',
          myVote === 1 ? 'text-mark' : 'text-muted hover:text-mark',
        )}
      >
        <ArrowBigUp className="size-4.5" fill={myVote === 1 ? 'currentColor' : 'none'} />
      </button>
      <span
        className={cn(
          'min-w-6 text-center text-xs font-medium tabular-nums',
          myVote === 1 && 'text-mark',
          myVote === -1 && 'text-danger',
        )}
      >
        {score}
      </span>
      <button
        type="button"
        onClick={() => void cast(-1)}
        aria-label="Downvote"
        aria-pressed={myVote === -1}
        className={cn(
          'grid place-items-center rounded-md p-0.5 transition-colors duration-150 hover:bg-danger/8',
          myVote === -1 ? 'text-danger' : 'text-muted hover:text-danger',
        )}
      >
        <ArrowBigDown className="size-4.5" fill={myVote === -1 ? 'currentColor' : 'none'} />
      </button>
    </div>
  )
}
