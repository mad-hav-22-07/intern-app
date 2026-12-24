import type { ReactNode } from 'react'
import { Progress } from '@/components/ui/Progress'

/** A marked paper: what was asked on the left, and how it went on the right, in view while the page scrolls. */
export function ReviewFrame({ children, aside }: { children: ReactNode; aside: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_15rem] items-start gap-x-14">
      <div className="min-w-0">{children}</div>
      <aside aria-label="Score" className="scroll-thin sticky top-6 max-h-[calc(100dvh-3rem)] space-y-6 overflow-y-auto pb-1">
        {aside}
      </aside>
    </div>
  )
}

export function Score({
  score,
  total,
  unit,
  facts,
}: {
  score: number
  total: number
  unit: string
  facts: [label: string, value: string][]
}) {
  const pct = Math.round((score / total) * 100)
  return (
    <div>
      <p className="text-2xl font-semibold tabular-nums">
        {score}/{total}
      </p>
      <p className="text-xs tabular-nums text-muted">
        {unit}, {pct}%
      </p>
      <Progress value={pct} className="mt-3" />
      <dl className="mt-3 divide-y divide-line-soft text-xs">
        {facts.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 py-2">
            <dt className="text-muted">{label}</dt>
            <dd className="tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
