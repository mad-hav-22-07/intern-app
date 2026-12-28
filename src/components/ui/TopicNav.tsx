import { Fragment } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useWide } from '@/hooks/useWide'
import { cn } from '@/lib/cn'
import { Select } from './Field'
import { SlidingMark, useSlidingMark } from './SlidingMark'

export type TopicGroup = {
  title?: string
  /** Leave `total` out while the count isn't known. */
  topics: { id: string; title: string; to: string; done: number; total?: number }[]
}

type Topic = TopicGroup['topics'][number]

const countOf = (t: Topic) => (t.done > 0 ? `${t.done}/${t.total}` : t.total)

/** The list of topics beside a long page. It stays in view while the page scrolls. On a phone, a menu above the page. */
export function TopicNav({ groups, current }: { groups: TopicGroup[]; current: string }) {
  const wide = useWide()
  return wide ? <TopicList groups={groups} current={current} /> : <TopicSelect groups={groups} current={current} />
}

function TopicList({ groups, current }: { groups: TopicGroup[]; current: string }) {
  const list = useSlidingMark(current)
  return (
    <nav
      ref={list}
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
                    'relative flex justify-between gap-3 rounded-lg px-3 py-1.5 text-sm outline-offset-[-2px] transition-colors duration-150',
                    t.id === current ? 'font-semibold' : 'hover:bg-surface-2',
                    t.total === 0 && 'text-muted',
                  )}
                >
                  <SlidingMark on={t.id === current} className="rounded-lg bg-accent-soft" />
                  <span className="min-w-0 wrap-anywhere">{t.title}</span>
                  <span className="shrink-0 text-2xs leading-5 font-normal tabular-nums text-muted">
                    {countOf(t)}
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

function TopicSelect({ groups, current }: { groups: TopicGroup[]; current: string }) {
  const navigate = useNavigate()
  const topics = groups.flatMap((g) => g.topics)
  const options = (list: Topic[]) =>
    list.map((t) => {
      const count = countOf(t)
      return (
        <option key={t.id} value={t.id}>
          {count === undefined ? t.title : `${t.title} (${count})`}
        </option>
      )
    })

  return (
    <div className="mb-6">
      <p aria-hidden className="mb-1 text-xs text-muted">Topic</p>
      <Select aria-label="Topic" value={current} onChange={(e) => navigate(topics.find((t) => t.id === e.target.value)!.to)}>
        {!topics.some((t) => t.id === current) && <option value={current}>Choose a topic</option>}
        {groups.map(({ title, topics }, i) =>
          title ? <optgroup key={title} label={title}>{options(topics)}</optgroup> : <Fragment key={i}>{options(topics)}</Fragment>,
        )}
      </Select>
    </div>
  )
}
