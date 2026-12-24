import { useState, type FormEvent, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { CodeField, EmailField, FormError, PasswordField, TextButton } from '@/components/account/AuthFields'
import { Button } from '@/components/ui/Button'
import { Input, Label } from '@/components/ui/Field'
import { useApp } from '@/context/AppContext'
import { INSTITUTE_DOMAIN, confirmSignUp, isDevSignIn, resendCode, signUp } from '@/lib/auth'

const INSIDE = [
  ['Blue Book', 'Rounds, eligibility and student notes for 182 company entries.'],
  ['Practice', 'Coding and SQL problems that run against test cases.'],
  ['Daily challenge', "One question a day for each role you're aiming for."],
  ['Forum', 'Interview experiences and questions from other IITM students.'],
]

type Mode = 'signin' | 'signup' | 'code'

export default function Login() {
  const { signIn } = useApp()
  const nav = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/'

  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  function switchTo(next: Mode) {
    setMode(next)
    setError('')
    setNote('')
    setCode('')
  }

  async function enter() {
    const result = await signIn(email, password)
    if (result.ok) nav(from, { replace: true })
    else if (result.needsCode) switchTo('code')
    else setError(result.error)
  }

  async function create() {
    const result = await signUp({ email, password, name })
    if (result.ok) switchTo('code')
    else setError(result.error)
  }

  async function confirm() {
    const result = await confirmSignUp(email, code)
    if (result.ok) await enter()
    else setError(result.error)
  }

  const submit = (action: () => Promise<void>) => async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setNote('')
    setBusy(true)
    try {
      await action()
    } finally {
      setBusy(false)
    }
  }

  async function resend() {
    setError('')
    const result = await resendCode(email)
    if (result.ok) setNote('Sent. It can take a minute to arrive.')
    else setError(result.error)
  }

  let form: ReactNode
  if (isDevSignIn) {
    form = (
      <form onSubmit={submit(enter)} className="space-y-4">
        <Heading title="Local sign-in">
          For development on this laptop only. Any roll number works and there is no password.
        </Heading>
        <div>
          <Label>Roll number</Label>
          <Input
            aria-label="Roll number"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="ME23B042"
            autoFocus
            required
          />
        </div>
        <FormError>{error}</FormError>
        <Submit busy={busy}>Sign in</Submit>
      </form>
    )
  } else if (mode === 'signin') {
    form = (
      <form onSubmit={submit(enter)} className="space-y-4">
        <Heading title="Sign in">Use your institute email.</Heading>
        <EmailField value={email} onChange={setEmail} />
        <PasswordField
          label="Password"
          hint={<TextButton onClick={() => nav('/reset-password', { state: { email } })}>Forgot password?</TextButton>}
          value={password}
          onChange={setPassword}
        />
        <FormError>{error}</FormError>
        <Submit busy={busy}>Sign in</Submit>
        <p className="text-xs text-muted">
          New here? <TextButton onClick={() => switchTo('signup')}>Create an account</TextButton>
        </p>
      </form>
    )
  } else if (mode === 'signup') {
    form = (
      <form onSubmit={submit(create)} className="space-y-4">
        <Heading title="Create your account">Open to @{INSTITUTE_DOMAIN} addresses.</Heading>
        <EmailField value={email} onChange={setEmail} />
        <div>
          <Label>Full name</Label>
          <Input
            aria-label="Full name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            maxLength={80}
            required
          />
        </div>
        <PasswordField label="Password" value={password} onChange={setPassword} isNew />
        <FormError>{error}</FormError>
        <Submit busy={busy}>Create account</Submit>
        <p className="text-xs text-muted">
          Already have an account? <TextButton onClick={() => switchTo('signin')}>Sign in</TextButton>
        </p>
      </form>
    )
  } else {
    form = (
      <form onSubmit={submit(confirm)} className="space-y-4">
        <Heading title="Check your email">
          If {email} is new here, we've sent it a 6-digit code. If you already have an account, no code
          will come: sign in or reset your password instead.
        </Heading>
        <CodeField value={code} onChange={setCode} />
        <FormError>{error}</FormError>
        {note && <p className="text-xs text-accent">{note}</p>}
        <Submit busy={busy}>Confirm and sign in</Submit>
        <p className="flex justify-between text-xs text-muted">
          <TextButton onClick={() => switchTo('signin')}>Back to sign in</TextButton>
          <TextButton onClick={resend}>Send a new code</TextButton>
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
            Internship Preparation Drive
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
        <div className="w-full max-w-sm">{form}</div>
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

function Submit({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <Button type="submit" variant="primary" className="w-full" disabled={busy}>
      {busy ? 'One moment…' : children}
    </Button>
  )
}
