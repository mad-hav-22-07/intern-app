import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/cn'

export function Card({
  className,
  hover,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { hover?: boolean }) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-line bg-surface',
        hover && 'transition-colors duration-150 hover:border-muted/50',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  )
}

export function CardHead({
  title,
  sub,
  action,
  className,
}: {
  title: ReactNode
  sub?: ReactNode
  /** Not drawn. Kept so pages that still pass one compile. */
  icon?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex items-start justify-between gap-3 px-5 pt-5', className)}>
      <div className="min-w-0">
        <h3 className="truncate text-sm font-semibold">{title}</h3>
        {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
