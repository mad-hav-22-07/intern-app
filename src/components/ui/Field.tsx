import type { ComponentProps, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'
import { ChevronDown, Search } from 'lucide-react'
import { cn } from '@/lib/cn'

const base =
  'w-full rounded-xl border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-muted ' +
  'transition-colors duration-150 hover:border-control focus:border-mark focus:outline-2 ' +
  'focus:outline-offset-0 focus:outline-mark/20 disabled:bg-surface-2 disabled:text-muted'

export function Label({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-2">
      <label className="text-xs font-medium">{children}</label>
      {hint && <span className="text-2xs text-muted">{hint}</span>}
    </div>
  )
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(base, 'h-10', className)} {...rest} />
}

export function SearchField({
  label,
  value,
  onChange,
  className,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  className?: string
}) {
  return (
    <div className={cn('relative max-sm:basis-full!', className)}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
      <Input
        type="search"
        aria-label={label}
        placeholder={label}
        className="pl-10"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}

export function Textarea({ className, ...rest }: ComponentProps<'textarea'>) {
  return <textarea className={cn(base, 'py-2 leading-relaxed', className)} {...rest} />
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select className={cn(base, 'h-10 appearance-none pr-9', className)} {...rest}>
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
        checked ? 'border-mark/40 bg-mark-soft' : 'border-line bg-surface hover:bg-surface-2',
      )}
    >
      <CheckMark checked={checked} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">
          {icon && <span className="mr-1.5 inline-block align-[-2px]">{icon}</span>}
          {label}
        </span>
        {sub && <span className="mt-0.5 block truncate text-xs text-muted max-lg:whitespace-normal">{sub}</span>}
      </span>
    </button>
  )
}

/** `correct` says that something is done, and is green. Any other choice or filter leaves it out. */
type TickTone = 'correct'

/** A plain checkbox, for rows and filters. */
export function Tick({
  tone,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'> & { tone?: TickTone }) {
  return <input type="checkbox" className={cn('tick', tone && 'tick-correct')} {...rest} />
}

/** The box itself, for rows that build their own checkbox button. */
export function CheckMark({ checked, tone }: { checked: boolean; tone?: TickTone }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-4.5 shrink-0 place-items-center rounded-md border transition-colors duration-150',
        !checked && 'border-control bg-surface',
        checked && (tone ? 'border-correct-fill bg-correct-fill text-correct-fg' : 'border-mark bg-mark text-mark-fg'),
      )}
    >
      <svg
        viewBox="0 0 20 20"
        className={cn('size-3', checked ? 'transition-[clip-path] duration-200 ease-settle [clip-path:inset(0)]' : '[clip-path:inset(0_100%_0_0)]')}
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
      >
        <path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  )
}
