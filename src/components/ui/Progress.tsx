import { cn } from '@/lib/cn'

export function Progress({ value, className }: { value: number; className?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)))
  return (
    <div className={cn('h-1.5 overflow-hidden rounded-full bg-line', className)}>
      <div
        className="h-full rounded-full bg-mark transition-transform duration-500 ease-settle"
        style={{ transform: `translateX(${v - 100}%)` }}
      />
    </div>
  )
}
