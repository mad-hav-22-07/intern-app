import { useEffect, useState, type ReactNode } from 'react'
import { Check, Eye, EyeOff } from 'lucide-react'
import { Input, Label } from '@/components/ui/Field'
import { useWide } from '@/hooks/useWide'
import { INSTITUTE_DOMAIN, passwordChecks } from '@/lib/auth'
import { cn } from '@/lib/cn'

export function AddressField({ value, onChange }: { value: string; onChange: (address: string) => void }) {
  const isWholeAddress = value.includes('@')
  const wide = useWide()
  return (
    <div>
      <Label>Roll number or institute email</Label>
      <div className="relative">
        <Input
          aria-label="Roll number or institute email"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="me23b000"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={128}
          className={cn('h-12', !isWholeAddress && 'pr-38')}
          autoFocus={wide}
          required
        />
        {!isWholeAddress && (
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted">
            @{INSTITUTE_DOMAIN}
          </span>
        )}
      </div>
    </div>
  )
}

export function PasswordField({
  label,
  value,
  onChange,
  isNew,
  required = true,
}: {
  label: string
  value: string
  onChange: (password: string) => void
  /** Shows the rules, and tells password managers to suggest one. */
  isNew?: boolean
  required?: boolean
}) {
  const [visible, setVisible] = useState(false)
  return (
    <div>
      <Label>{label}</Label>
      <div className="relative">
        <Input
          type={visible ? 'text' : 'password'}
          aria-label={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={isNew ? 'new-password' : 'current-password'}
          maxLength={256}
          className="h-12 pr-12"
          required={required}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-xl text-muted outline-nav -outline-offset-2 hover:text-ink"
          aria-label={visible ? 'Hide password' : 'Show password'}
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      {isNew && (
        <ul className="mt-2 space-y-1">
          {passwordChecks(value).map(({ label: rule, met }) => (
            <li key={rule} className={cn('flex items-center gap-1.5 text-xs', met && value ? 'text-nav-correct' : 'text-nav-muted')}>
              <span className="grid size-3.5 place-items-center">
                {met && value ? (
                  <Check className="size-3.5" strokeWidth={2.5} />
                ) : (
                  <span className="size-1 rounded-full bg-nav-muted" />
                )}
              </span>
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
        className="h-12 tabular-nums tracking-[0.3em]"
        autoFocus
        required
      />
    </div>
  )
}

export function FormError({ children }: { children: string }) {
  if (!children) return null
  return (
    <p role="alert" className="rounded-xl bg-accent-soft px-3.5 py-2.5 text-xs font-medium text-danger">
      {children}
    </p>
  )
}

export function TextButton({
  onClick,
  disabled,
  children,
}: {
  onClick: () => void
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="link text-nav-ink tabular-nums max-lg:-my-3 disabled:text-nav-muted disabled:no-underline"
    >
      {children}
    </button>
  )
}

const RESEND_WAIT_MS = 30_000

/** Waits first: an email takes a moment, and each new code cancels the one on its way. */
export function ResendButton({ sentAt, onClick }: { sentAt: number; onClick: () => void }) {
  const [now, setNow] = useState(sentAt)
  const secondsLeft = Math.ceil((sentAt + RESEND_WAIT_MS - now) / 1000)
  const waiting = secondsLeft > 0

  useEffect(() => {
    setNow(Date.now())
    if (!waiting) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [sentAt, waiting])

  return (
    <TextButton onClick={onClick} disabled={waiting}>
      {waiting ? `Send a new code in ${secondsLeft} s` : 'Send a new code'}
    </TextButton>
  )
}

/** Only shown on a laptop. */
export function DevCode({ code }: { code?: string }) {
  return (
    <p className="rounded-xl bg-nav-2 px-3.5 py-2.5 text-xs">
      No email is sent on a laptop.{' '}
      {code ? (
        <>
          Your code is <span className="font-medium tabular-nums">{code}</span>.
        </>
      ) : (
        'There is no code to show: this address has no account here, or the page was reloaded.'
      )}
    </p>
  )
}
