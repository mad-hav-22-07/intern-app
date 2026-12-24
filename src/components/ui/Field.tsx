import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/cn'

const base =
  'w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink placeholder:text-muted ' +
  'transition-colors duration-150 hover:border-muted/50 focus:border-accent focus:outline-2 ' +
  'focus:outline-offset-0 focus:outline-accent/25 disabled:bg-surface-2 disabled:text-muted'

export function Label({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-2">
      <label className="text-xs font-medium">{children}</label>
      {hint && <span className="text-2xs text-muted">{hint}</span>}
    </div>
  )
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(base, 'h-9', className)} {...rest} />
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(base, 'py-2 leading-relaxed', className)} {...rest} />
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select className={cn(base, 'h-9 appearance-none pr-9', className)} {...rest}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
    </div>
  )
}

export function Checkbox({
  checked,
  onChange,
  label,
  sub,
  icon,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: ReactNode
  sub?: ReactNode
  icon?: ReactNode
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        'flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors duration-150',
        checked ? 'border-accent/40 bg-accent-soft' : 'border-line bg-surface hover:bg-surface-2',
      )}
    >
      <CheckMark checked={checked} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">
          {icon && <span className="mr-1.5 inline-block align-[-2px]">{icon}</span>}
          {label}
        </span>
        {sub && <span className="mt-0.5 block truncate text-xs text-muted">{sub}</span>}
      </span>
    </button>
  )
}

/** The box itself, for rows that build their own checkbox button. */
export function CheckMark({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-4.5 shrink-0 place-items-center rounded-md border transition-colors duration-150',
        checked ? 'border-accent bg-accent text-accent-fg' : 'border-muted/60 bg-surface',
      )}
    >
      {checked && (
        <svg viewBox="0 0 20 20" className="size-3" fill="none" stroke="currentColor" strokeWidth="3">
          <path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </span>
  )
}
