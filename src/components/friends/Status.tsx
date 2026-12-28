import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Page'
import { keepFocus } from '@/lib/keepFocus'

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex items-center justify-between gap-4 rounded-xl border border-line bg-surface-2 px-4 py-3">
      <p className="text-sm">{message}</p>
      <Button
        size="sm"
        onClick={(e) => {
          keepFocus(e.currentTarget)
          onRetry()
        }}
      >
        Try again
      </Button>
    </div>
  )
}

export function ActionError({ message }: { message: string | null }) {
  return message && <p role="alert" className="text-sm text-danger">{message}</p>
}

export function RowSkeletons({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-12 w-full" />
      ))}
    </div>
  )
}
