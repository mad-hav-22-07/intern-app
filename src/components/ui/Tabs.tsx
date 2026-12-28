import type { KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { SlidingMark, useSlidingMark } from './SlidingMark'

export function Tabs<T extends string>({
  value,
  onChange,
  items,
  className,
  size = 'md',
  label,
}: {
  value: T
  onChange: (v: T) => void
  items: { value: T; label: string; count?: number }[]
  className?: string
  size?: 'sm' | 'md'
  label?: string
}) {
  const list = useSlidingMark(value)
  const activeIndex = Math.max(0, items.findIndex((it) => it.value === value))

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const last = items.length - 1
    const next = {
      ArrowRight: activeIndex === last ? 0 : activeIndex + 1,
      ArrowLeft: activeIndex === 0 ? last : activeIndex - 1,
      Home: 0,
      End: last,
    }[e.key]
    if (next === undefined) return
    e.preventDefault()
    onChange(items[next].value)
    e.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')[next].focus()
  }

  return (
    <div
      ref={list}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn('isolate inline-flex items-center gap-0.5 rounded-xl bg-line-soft p-1 max-sm:flex max-sm:flex-wrap max-sm:*:grow', className)}
    >
      {items.map((it, i) => {
        const active = value === it.value
        return (
          <button
            key={it.value}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={i === activeIndex ? 0 : -1}
            onClick={() => onChange(it.value)}
            className={cn(
              'relative whitespace-nowrap rounded-lg text-xs font-medium transition-colors duration-150',
              size === 'sm' ? 'px-2.5 py-1' : 'px-3.5 py-1.5 max-sm:px-2',
              active ? 'text-ink forced-colors:shadow-card' : 'text-muted hover:text-ink',
            )}
          >
            <SlidingMark on={active} className="rounded-lg bg-raised shadow-card forced-colors:hidden" />
            {it.label}
            {it.count !== undefined && (
              <span className="ml-1.5 font-normal tabular-nums text-muted">{it.count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}
