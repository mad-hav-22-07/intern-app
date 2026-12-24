import { useState, type ReactNode } from 'react'
import { Check, Eye, EyeOff } from 'lucide-react'
import { Input, Label } from '@/components/ui/Field'
import { passwordChecks } from '@/lib/auth'
import { cn } from '@/lib/cn'

export function EmailField({ value, onChange }: { value: string; onChange: (email: string) => void }) {
  return (
    <div>
      <Label>Institute email</Label>
      <Input
        type="email"
        aria-label="Institute email"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="rollnumber@smail.iitm.ac.in"
        autoComplete="username"
        autoFocus
        required
      />
    </div>
  )
}

export function PasswordField({
  label,
  hint,
  value,
  onChange,
  isNew,
}: {
  label: string
  hint?: ReactNode
  value: string
  onChange: (password: string) => void
  /** Shows the rules, and tells password managers to suggest one. */
  isNew?: boolean
}) {
  const [visible, setVisible] = useState(false)
  return (
    <div>
      <Label hint={hint}>{label}</Label>
      <div className="relative">
        <Input
          type={visible ? 'text' : 'password'}
          aria-label={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={isNew ? 'new-password' : 'current-password'}
          className="pr-10"
          required
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted hover:text-ink"
          aria-label={visible ? 'Hide password' : 'Show password'}
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      {isNew && (
        <ul className="mt-2 space-y-1">
          {passwordChecks(value).map(({ label: rule, met }) => (
            <li key={rule} className={cn('flex items-center gap-1.5 text-xs', met && value ? 'text-accent' : 'text-muted')}>
              <Check className={cn('size-3.5', !(met && value) && 'opacity-25')} strokeWidth={2.5} />
              {rule}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function CodeField({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  return (
    <div>
      <Label>Code from the email</Label>
      <Input
        aria-label="Code from the email"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="\d{6}"
        title="The 6-digit code from the email"
        className="tabular-nums tracking-[0.3em]"
        autoFocus
        required
      />
    </div>
  )
}

export function FormError({ children }: { children: string }) {
  if (!children) return null
  return (
    <p role="alert" className="rounded-xl border border-danger/30 bg-danger/8 px-3 py-2.5 text-xs text-danger">
      {children}
    </p>
  )
}

export function TextButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="font-medium text-accent hover:underline">
      {children}
    </button>
  )
}
