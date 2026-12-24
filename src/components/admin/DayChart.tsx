import { useState, type KeyboardEvent } from 'react'
import { istDate } from '@/data/competitions'
import { cn } from '@/lib/cn'

/** One column per day. The day under the pointer, or picked with the arrow keys, is written out. */
export function DayChart({ title, days }: { title: string; days: { day: string; value: number }[] }) {
  const last = days.length - 1
  const [picked, setPicked] = useState<number | null>(null)
  const shown = picked ?? last
  const highest = Math.max(...days.map((d) => d.value))
  const { day, value } = days[shown]
  const label = shown === last ? 'Today' : istDate(day)

  const onKeyDown = (e: KeyboardEvent) => {
    const next = { ArrowLeft: shown - 1, ArrowRight: shown + 1, Home: 0, End: last }[e.key]
    if (next === undefined) return
    e.preventDefault()
    setPicked(Math.min(last, Math.max(0, next)))
  }

  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="text-sm font-semibold">{title}</h3>
        <p className="text-xs text-muted">
          {label}: <span className="font-semibold tabular-nums text-ink">{value}</span>
        </p>
      </div>
      <div className="mt-3 flex gap-2">
        <div className="flex w-6 shrink-0 flex-col justify-between text-right text-2xs tabular-nums text-muted" aria-hidden>
          <span className="-mt-2">{highest || ''}</span>
          <span className="-mb-2">0</span>
        </div>
        <div
          role="slider"
          tabIndex={0}
          aria-label={title}
          aria-valuemin={0}
          aria-valuemax={last}
          aria-valuenow={shown}
          aria-valuetext={`${label}: ${value}`}
          onKeyDown={onKeyDown}
          onMouseLeave={() => setPicked(null)}
          onBlur={() => setPicked(null)}
          className="flex h-28 min-w-0 flex-1 border-b border-t border-b-line border-t-line-soft"
        >
          {days.map((d, i) => (
            <div
              key={d.day}
              onMouseEnter={() => setPicked(i)}
              className={cn('flex flex-1 items-end justify-center px-px', i === picked && 'bg-surface-2')}
            >
              {d.value > 0 && (
                <div
                  className={cn('w-full max-w-6 rounded-t-md', i === picked ? 'bg-accent-dim' : 'bg-accent')}
                  style={{ height: `${(d.value / highest) * 100}%` }}
                />
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-1.5 flex justify-between pl-8 text-2xs text-muted" aria-hidden>
        <span>{istDate(days[0].day)}</span>
        <span>Today</span>
      </div>
    </div>
  )
}
