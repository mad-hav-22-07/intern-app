import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/cn'
import { buttonClass } from './Button'

/** Above the title of a page about one thing. It names the list that the thing is in. */
export function BackLink({ to, children }: { to: string; children: string }) {
  return (
    <Link to={to} className="mb-3 flex w-fit items-center gap-1.5 text-xs text-muted hover:text-ink max-lg:-mt-3 max-lg:mb-0 max-lg:min-h-11">
      <ArrowLeft className="size-3.5" /> {children}
    </Link>
  )
}

export function PageHeader({
  title,
  sub,
  actions,
}: {
  title: string
  sub?: string
  actions?: ReactNode
}) {
  return (
    <div className="mb-8 flex items-start justify-between gap-6 max-lg:mb-6 max-sm:flex-col max-sm:gap-4">
      <div className="min-w-0">
        <h1 className="wrap-anywhere text-2xl font-semibold">{title}</h1>
        {sub && <p className="mt-1.5 max-w-2xl text-sm text-muted">{sub}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  )
}

/**
 * The row under the title: search and filters on the left, a count on the right. On a phone the search has its own
 * line, and everything else goes two to a line.
 */
export function FilterBar({ children, count }: { children: ReactNode; count?: string }) {
  return (
    <div className="mb-8 flex flex-wrap items-center gap-3 max-lg:mb-6 max-sm:*:w-auto max-sm:*:grow max-sm:*:basis-[calc(50%-0.375rem)]">
      {children}
      {count && (
        <p aria-live="polite" className="ml-auto text-right text-xs tabular-nums text-muted">
          {count}
        </p>
      )}
    </div>
  )
}

export function EmptyState({
  title,
  sub,
  action,
  className,
}: {
  title: string
  sub?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('rounded-2xl bg-surface-2 px-6 py-14 text-center max-lg:py-10', className)}>
      <p className="text-base font-semibold">{title}</p>
      {sub && <p className="mx-auto mt-1 max-w-md wrap-anywhere text-sm text-muted">{sub}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

/** Instead of a page about one thing, when there is no such thing or it isn't theirs. Goes under a `BackLink`. */
export function Missing({ title, sub, to, action }: { title: string; sub?: string; to: string; action: string }) {
  return (
    <>
      <PageHeader title={title} sub={sub} />
      <Link to={to} className={buttonClass('primary')}>
        {action}
      </Link>
    </>
  )
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-base font-semibold">{children}</h2>
      {right}
    </div>
  )
}

/** Placeholder block while something loads. Sized by the caller. */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton rounded-md', className)} />
}
