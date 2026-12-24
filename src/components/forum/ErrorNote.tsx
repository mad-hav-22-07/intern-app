import { Button } from '@/components/ui/Button'

export function ErrorNote({ title, message, onRetry }: { title: string; message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-danger/30 bg-danger/8 p-4">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-danger">{title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">{message}</p>
      </div>
      <Button size="sm" onClick={onRetry}>
        Try again
      </Button>
    </div>
  )
}
