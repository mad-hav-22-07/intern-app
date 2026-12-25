import type { ReactNode } from 'react'

/** Rows under a heading that stays in view while they scroll. Each child is an `<li>`. */
export function RowGroup({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <section>
      <h3 className="sticky top-(--bar) z-10 flex items-baseline gap-2 border-b border-line bg-surface pb-2 pt-6 text-xs font-medium">
        {title}
        <span className="font-normal tabular-nums text-muted">{count}</span>
      </h3>
      <ul className="divide-y divide-line-soft">{children}</ul>
    </section>
  )
}
