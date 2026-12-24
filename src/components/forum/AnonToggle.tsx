import { Eye, EyeOff } from 'lucide-react'
import { cn } from '@/lib/cn'

export function AnonToggle({
  value,
  onChange,
  name,
}: {
  value: boolean
  onChange: (v: boolean) => void
  name: string
}) {
  const Icon = value ? EyeOff : Eye
  return (
    <div className="flex min-w-0 items-center gap-2">
      <button
        type="button"
        onClick={() => onChange(!value)}
        aria-pressed={value}
        title={value ? 'Click to post with your name' : 'Click to hide your name and roll number'}
        className={cn(
          'flex min-w-0 max-w-72 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors',
          value
            ? 'border-accent/50 bg-accent-soft text-accent'
            : 'border-line bg-surface-2 text-muted hover:text-ink',
        )}
      >
        <Icon className="size-3.5 shrink-0" />
        <span className="truncate">{value ? 'Posting anonymously' : `Posting as ${name}`}</span>
      </button>
      {value && <span className="text-xs text-muted">Not counted in your streak</span>}
    </div>
  )
}
