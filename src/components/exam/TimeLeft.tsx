import { cn } from '@/lib/cn'
import { clock } from '@/lib/time'

/** The clock of a paper or an interview, at the right end of the title. */
export function TimeLeft({ seconds }: { seconds: number }) {
  return (
    <p role="timer" className="text-right max-sm:flex max-sm:items-baseline max-sm:gap-1.5">
      <span className={cn('block text-2xl font-semibold tabular-nums', seconds < 60 && 'text-danger')}>{clock(seconds)}</span>
      <span className="block text-xs text-muted">{seconds > 0 ? 'left' : 'Time is up'}</span>
    </p>
  )
}
