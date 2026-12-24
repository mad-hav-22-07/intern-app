import { useRef } from 'react'
import { ArrowBigDown, ArrowBigUp } from 'lucide-react'
import type { Vote } from '@shared/contracts/forum'
import { cn } from '@/lib/cn'

export function VoteControl({
  score,
  myVote,
  onVote,
  vertical,
}: {
  score: number
  myVote: Vote
  onVote: (value: 1 | -1) => Promise<void>
  vertical?: boolean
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
    <div className={cn('flex items-center gap-0.5', vertical && 'flex-col')}>
      <button
        type="button"
        onClick={() => void cast(1)}
        aria-label="Upvote"
        aria-pressed={myVote === 1}
        className={cn(
          'rounded-md p-0.5 transition-colors hover:bg-accent-soft',
          myVote === 1 ? 'text-accent' : 'text-muted hover:text-accent',
        )}
      >
        <ArrowBigUp className="size-4.5" fill={myVote === 1 ? 'currentColor' : 'none'} />
      </button>
      <span
        className={cn(
          'min-w-6 text-center text-xs font-medium tabular-nums',
          myVote === 1 && 'text-accent',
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
          'rounded-md p-0.5 transition-colors hover:bg-danger/8',
          myVote === -1 ? 'text-danger' : 'text-muted hover:text-danger',
        )}
      >
        <ArrowBigDown className="size-4.5" fill={myVote === -1 ? 'currentColor' : 'none'} />
      </button>
    </div>
  )
}
