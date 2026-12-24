import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

type Tone = 'accent' | 'correct' | 'neutral' | 'warn' | 'danger' | 'outline'

const tones: Record<Tone, string> = {
  accent: 'border-transparent bg-accent-soft text-ink',
  correct: 'border-transparent bg-correct-soft text-correct',
  neutral: 'border-transparent bg-surface-2 text-muted',
  warn: 'border-transparent bg-warn/8 text-warn',
  danger: 'border-transparent bg-danger/8 text-danger',
  outline: 'border-line text-muted',
}

export function Badge({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: Tone
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-1.5 py-px text-2xs font-medium',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}
