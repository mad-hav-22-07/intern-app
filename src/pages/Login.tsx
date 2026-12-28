import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  AddressField,
  CodeField,
  DevCode,
  FormError,
  PasswordField,
  ResendButton,
  TextButton,
} from '@/components/account/AuthFields'
import { AuthHeading } from '@/components/account/AuthPage'
import { Button } from '@/components/ui/Button'
import { Input, Label } from '@/components/ui/Field'
import { useApp } from '@/context/AppContext'
import {
  confirmCode,
  finishSignUp,
  isDevSignIn,
  resendCode,
  signUpUnderWay,
  startSignUp,
  toEmail,
  type PendingSignUp,
} from '@/lib/auth'
import { wakeDatabase } from '@/lib/wake'

type Step = 'signin' | 'address' | 'code' | 'details'

export default function Login() {
  const { signIn } = useApp()
  const nav = useNavigate()
  const opened = useLocation().state as { from?: string; address?: string; signUp?: boolean } | null

  const [saved] = useState(signUpUnderWay.read)
  const [step, setStep] = useState<Step>(saved?.step ?? (opened?.signUp ? 'address' : 'signin'))
  const [address, setAddress] = useState(saved?.pending.email ?? opened?.address ?? '')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [pending, setPending] = useState<PendingSignUp | null>(saved?.pending ?? null)
  const [sentAt, setSentAt] = useState(saved?.sentAt ?? 0)
  const [devCode, setDevCode] = useState<string>()
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [hasMoved, setHasMoved] = useState(false)

  useEffect(wakeDatabase, [])
  useEffect(() => {
    if (pending && (step === 'code' || step === 'details')) signUpUnderWay.save({ pending, step, sentAt })
    else signUpUnderWay.forget()
  }, [pending, step, sentAt])

  function goTo(next: Step) {
    setStep(next)
    if (next !== step) setHasMoved(true)
    setError('')
    setNote('')
    setCode('')
    if (next === 'signin') setPending(null)
  }

  async function enter() {
    const result = await signIn(address, password)
    if (result.ok) {
      signUpUnderWay.forget()
      return nav(opened?.from ?? '/', { replace: true })
    }
    goTo('signin')
    setError(result.error)
  }

  async function sendCode() {
    if (pending?.email === toEmail(address)) return sendAgain(pending)
    const result = await startSignUp(address)
    if (!result.ok) return setError(result.error)
    setPending(result.pending)
    codeSent(result.devCode)
  }

  async function sendAgain(signUp: PendingSignUp) {
    const result = await resendCode(signUp)
    if (!result.ok) return setError(result.error)
    if (result.confirmed) return goTo('details')
    codeSent(result.devCode)
    setNote('Sent. Older codes no longer work.')
  }

  function codeSent(shown?: string) {
    goTo('code')
    setSentAt(Date.now())
    if (isDevSignIn) setDevCode(shown)
  }

  async function checkCode(signUp: PendingSignUp) {
    const result = await confirmCode(signUp, code)
    if (result.ok) return goTo('details')
    if (!result.hasAccount) return setError(result.error)
    goTo('signin')
    setNote(`${result.error} Sign in, or press “Forgot password?” if you never chose a password.`)
  }

  async function finish(signUp: PendingSignUp) {
    const result = await finishSignUp(signUp, name, password)
    if (result.ok) await enter()
    else setError(result.error)
  }

  async function run(action: () => Promise<void>) {
    setError('')
    setNote('')
    setBusy(true)
    try {
      await action()
    } finally {
      setBusy(false)
    }
  }

  const submit = (action: () => Promise<void>) => (e: FormEvent) => {
    e.preventDefault()
    if (!busy) void run(action)
  }

  let form: ReactNode
  if (step === 'code' && pending) {
    form = (
      <form onSubmit={submit(() => checkCode(pending))} className="space-y-4">
        <AuthHeading title="Check your email">
          Step 2 of 3. We’ve sent a 6-digit code to{' '}
          <span className="break-words font-medium text-ink">{pending.email}</span>.
        </AuthHeading>
        {isDevSignIn && devCode && <DevCode code={devCode} />}
        <CodeField key={sentAt} value={code} onChange={setCode} />
        <FormError>{error}</FormError>
        <Note>{note}</Note>
        <Submit busy={busy}>Continue</Submit>
        <p className="flex justify-between pt-1 text-xs">
          <TextButton disabled={busy} onClick={() => goTo('address')}>Change address</TextButton>
          <ResendButton sentAt={sentAt} onClick={() => run(() => sendAgain(pending))} />
        </p>
        <p className="text-xs text-muted">The email can take a minute, and it may be in spam.</p>
      </form>
    )
  } else if (step === 'details' && pending) {
    form = (
      <form onSubmit={submit(() => finish(pending))} className="space-y-4">
        <AuthHeading title="Choose a name and password">
          Step 3 of 3. <span className="break-words font-medium text-ink">{pending.email}</span> is confirmed. Don’t
          reuse your smail password here.
        </AuthHeading>
        {/* Tells password managers which account the new password is for. */}
        <input value={pending.email} autoComplete="username" readOnly tabIndex={-1} aria-hidden className="sr-only" />
        <div>
          <Label>Full name</Label>
          <Input
            aria-label="Full name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            maxLength={80}
            className="h-12"
            autoFocus
            required
          />
        </div>
        <PasswordField label="Password" value={password} onChange={setPassword} isNew />
        <FormError>{error}</FormError>
        <Submit busy={busy}>Create account</Submit>
        <p className="pt-1 text-xs">
          <TextButton
            disabled={busy}
            onClick={() => {
              setAddress('')
              setPassword('')
              goTo('signin')
            }}
          >
            Sign in to another account
          </TextButton>
        </p>
      </form>
    )
  } else if (step === 'address') {
    form = (
      <form onSubmit={submit(sendCode)} className="space-y-4">
        <AuthHeading title="Create your account">
          Step 1 of 3. We’ll email you a code to check that the address is yours.
        </AuthHeading>
        <AddressField value={address} onChange={setAddress} />
        <FormError>{error}</FormError>
        <Submit busy={busy}>Send code</Submit>
        {/* Like every link here, off while busy: it moves up under the finger when an error goes away. */}
        <p className="pt-1 text-xs text-muted">
          Already have an account?{' '}
          <TextButton disabled={busy} onClick={() => goTo('signin')}>Sign in</TextButton>
        </p>
      </form>
    )
  } else {
    form = (
      <form onSubmit={submit(enter)} className="space-y-4">
        <AuthHeading title="Sign in">
          Use the password you chose for this site, not your smail password.
        </AuthHeading>
        <AddressField value={address} onChange={setAddress} />
        <PasswordField
          label="Password"
          value={password}
          onChange={setPassword}
          required={!isDevSignIn}
        />
        {isDevSignIn && (
          <p className="text-xs text-muted">
            On this laptop you can leave the password empty and sign in as any roll number.
          </p>
        )}
        <FormError>{error}</FormError>
        <Note>{note}</Note>
        <Submit busy={busy}>Sign in</Submit>
        <p className="flex flex-wrap justify-between gap-x-4 gap-y-5 pt-1 text-xs text-muted">
          <span>
            New here?{' '}
            <TextButton
              disabled={busy}
              onClick={() => {
                setPassword('')
                goTo('address')
              }}
            >
              Create an account
            </TextButton>
          </span>
          <TextButton disabled={busy} onClick={() => nav('/reset-password', { state: { address } })}>Forgot password?</TextButton>
        </p>
      </form>
    )
  }

  return <div key={step} className={hasMoved ? 'anim-fade' : undefined}>{form}</div>
}

function Note({ children }: { children: string }) {
  if (!children) return null
  return (
    <p role="status" className="text-xs">
      {children}
    </p>
  )
}

function Submit({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>
      {busy ? 'One moment…' : children}
    </Button>
  )
}
