import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Badge } from './Badge'

export function PageHeader({
  title,
  sub,
  actions,
  preview,
}: {
  title: string
  sub?: string
  /** Not drawn. Kept so pages that still pass one compile. */
  icon?: ReactNode
  actions?: ReactNode
  preview?: boolean
}) {
  return (
    <div className="mb-6 flex items-start justify-between gap-6">
      <div className="min-w-0">
        <div className="flex items-center gap-2.5">
          <h1 className="text-xl font-semibold">{title}</h1>
          {preview && <Badge tone="warn">Preview</Badge>}
        </div>
        {sub && <p className="mt-1 max-w-2xl text-sm text-muted">{sub}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  )
}

export function EmptyState({
  title,
  sub,
  action,
  className,
}: {
  /** Not drawn. Kept so pages that still pass one compile. */
  icon?: ReactNode
  title: string
  sub?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('rounded-2xl border border-line px-6 py-12 text-center', className)}>
      <p className="text-sm font-semibold">{title}</p>
      {sub && <p className="mx-auto mt-1 max-w-md text-sm text-muted">{sub}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-sm font-semibold">{children}</h2>
      {right}
    </div>
  )
}

/** Placeholder block while something loads. Sized by the caller. */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton rounded-md', className)} />
}
