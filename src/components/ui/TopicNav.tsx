import { Link } from 'react-router-dom'
import { cn } from '@/lib/cn'

export type TopicGroup = {
  title?: string
  /** Leave `total` out while the count isn't known. */
  topics: { id: string; title: string; to: string; done: number; total?: number }[]
}

/** The list of topics beside a long page. It stays in view while the page scrolls. */
export function TopicNav({ groups, current }: { groups: TopicGroup[]; current: string }) {
  return (
    <nav
      aria-label="Topics"
      className="scroll-thin sticky top-6 -ml-3 max-h-[calc(100dvh-1.5rem)] self-start overflow-y-auto pb-6 [scrollbar-gutter:stable]"
    >
      {groups.map(({ title, topics }, i) => (
        <div key={title ?? i} className="mt-5 first:mt-0">
          {title && <p className="px-3 pb-1.5 text-2xs text-muted">{title}</p>}
          <ul>
            {topics.map((t) => (
              <li key={t.id}>
                <Link
                  to={t.to}
                  aria-current={t.id === current ? 'true' : undefined}
                  onClick={() => window.scrollTo(0, 0)}
                  className={cn(
                    'flex justify-between gap-3 rounded-lg px-3 py-1.5 text-sm outline-offset-[-2px] transition-colors duration-150',
                    t.id === current ? 'bg-accent-soft font-semibold' : 'hover:bg-surface-2',
                    t.total === 0 && 'text-muted',
                  )}
                >
                  <span className="min-w-0 wrap-anywhere">{t.title}</span>
                  <span className="shrink-0 text-2xs leading-5 font-normal tabular-nums text-muted">
                    {t.done > 0 ? `${t.done}/${t.total}` : t.total}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}
