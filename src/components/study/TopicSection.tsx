import type { ReactNode } from 'react'

/** One topic of a page that has several under each other. */
export function TopicSection({
  title,
  note,
  right,
  children,
}: {
  title: string
  note?: string
  right: ReactNode
  children: ReactNode
}) {
  return (
    <section className="mt-12 first:mt-0">
      <div className="flex items-baseline justify-between gap-6 max-sm:flex-col max-sm:gap-0.5">
        <h2 className="min-w-0 wrap-anywhere text-xl font-semibold">{title}</h2>
        <div className="flex shrink-0 items-baseline gap-4 text-xs tabular-nums text-muted">{right}</div>
      </div>
      {note && <p className="mt-0.5 max-w-[70ch] text-xs text-muted">{note}</p>}
      {children}
    </section>
  )
}
