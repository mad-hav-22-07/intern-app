import { useState, type FormEvent, type ReactNode } from 'react'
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
import { Button } from '@/components/ui/Button'
import { Input, Label } from '@/components/ui/Field'
import { useApp } from '@/context/AppContext'
import {
  confirmCode,
  finishSignUp,
  isDevSignIn,
  resendCode,
  startSignUp,
  toEmail,
  type PendingSignUp,
} from '@/lib/auth'

const INSIDE = [
  ['Blue Book', 'Rounds, eligibility and student notes for 182 company entries.'],
  ['Practice', 'Coding and SQL problems that run against test cases.'],
  ['Daily challenge', "One question a day for each role you're aiming for."],
  ['Forum', 'Interview experiences and questions from other IITM students.'],
]

type Step = 'signin' | 'address' | 'code' | 'details'

export default function Login() {
  const { signIn } = useApp()
  const nav = useNavigate()
  const opened = useLocation().state as { from?: string; address?: string; signUp?: boolean } | null

  const [step, setStep] = useState<Step>(opened?.signUp ? 'address' : 'signin')
  const [address, setAddress] = useState(opened?.address ?? '')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [pending, setPending] = useState<PendingSignUp | null>(null)
  const [sentAt, setSentAt] = useState(0)
  const [devCode, setDevCode] = useState<string>()
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  function goTo(next: Step) {
    setStep(next)
    setError('')
    setNote('')
    setCode('')
    if (next === 'signin') setPending(null)
  }

  async function enter() {
    const result = await signIn(address, password)
    if (result.ok) return nav(opened?.from ?? '/', { replace: true })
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
        <Heading title="Check your email">
          Step 2 of 3. We've sent a 6-digit code to{' '}
          <span className="break-words font-medium text-ink">{pending.email}</span>. It can take a minute, and it
          may be in spam.
        </Heading>
        {isDevSignIn && <DevCode code={devCode} />}
        <CodeField key={sentAt} value={code} onChange={setCode} />
        <FormError>{error}</FormError>
        <Note>{note}</Note>
        <Submit busy={busy}>Continue</Submit>
        <p className="flex justify-between text-xs">
          <TextButton onClick={() => goTo('address')}>Change address</TextButton>
          <ResendButton sentAt={sentAt} onClick={() => run(() => sendAgain(pending))} />
        </p>
      </form>
    )
  } else if (step === 'details' && pending) {
    form = (
      <form onSubmit={submit(() => finish(pending))} className="space-y-4">
        <Heading title="Choose a name and password">
          Step 3 of 3. <span className="break-words font-medium text-ink">{pending.email}</span> is confirmed. Don't
          reuse your smail password here.
        </Heading>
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
            autoFocus
            required
          />
        </div>
        <PasswordField label="Password" value={password} onChange={setPassword} isNew />
        <FormError>{error}</FormError>
        <Submit busy={busy}>Create account</Submit>
      </form>
    )
  } else if (step === 'address') {
    form = (
      <form onSubmit={submit(sendCode)} className="space-y-4">
        <Heading title="Create your account">
          Step 1 of 3. We'll email you a code to check that the address is yours.
        </Heading>
        <AddressField value={address} onChange={setAddress} />
        <FormError>{error}</FormError>
        <Submit busy={busy}>Send code</Submit>
        <p className="text-xs text-muted">
          Already have an account? <TextButton onClick={() => goTo('signin')}>Sign in</TextButton>
        </p>
      </form>
    )
  } else {
    form = (
      <form onSubmit={submit(enter)} className="space-y-4">
        <Heading title="Sign in">
          Use the password you chose for this site, not your smail password.
        </Heading>
        <AddressField value={address} onChange={setAddress} />
        <PasswordField
          label="Password"
          hint={
            <TextButton onClick={() => nav('/reset-password', { state: { address } })}>Forgot password?</TextButton>
          }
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
        <p className="text-xs text-muted">
          New here?{' '}
          <TextButton
            onClick={() => {
              setPassword('')
              goTo('address')
            }}
          >
            Create an account
          </TextButton>
        </p>
      </form>
    )
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="hidden flex-col justify-center bg-nav px-12 py-10 text-nav-ink lg:flex xl:px-20">
        <div className="max-w-md">
          <p className="text-sm text-nav-accent">IIT Madras</p>
          <h1 className="mt-2 text-3xl font-semibold leading-tight tracking-tight">
            Internship Prep
          </h1>
          <dl className="mt-10 divide-y divide-nav-line border-y border-nav-line">
            {INSIDE.map(([title, body]) => (
              <div key={title} className="grid grid-cols-[8.5rem_1fr] gap-4 py-3.5 text-sm">
                <dt className="font-medium">{title}</dt>
                <dd className="leading-relaxed text-nav-muted">{body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-10">
        <div key={step} className="w-full max-w-sm">
          {form}
        </div>
      </div>
    </div>
  )
}

function Heading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="pb-3">
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-muted">{children}</p>
    </div>
  )
}

function Note({ children }: { children: string }) {
  if (!children) return null
  return (
    <p role="status" className="text-xs text-accent">
      {children}
    </p>
  )
}

function Submit({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <Button type="submit" variant="primary" className="w-full" disabled={busy}>
      {busy ? 'One moment…' : children}
    </Button>
  )
}
