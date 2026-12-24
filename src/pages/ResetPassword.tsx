import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { CodeField, EmailField, FormError, PasswordField, TextButton } from '@/components/account/AuthFields'
import { Button } from '@/components/ui/Button'
import { useApp } from '@/context/AppContext'
import { isDevSignIn, requestPasswordReset, resetPassword } from '@/lib/auth'

export default function ResetPassword() {
  const { signIn } = useApp()
  const nav = useNavigate()
  const [email, setEmail] = useState((useLocation().state as { email?: string } | null)?.email ?? '')
  const [codeSent, setCodeSent] = useState(false)
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function sendCode() {
    const result = await requestPasswordReset(email)
    if (result.ok) setCodeSent(true)
    else setError(result.error)
  }

  async function changePassword() {
    const result = await resetPassword(email, code, password)
    if (!result.ok) return setError(result.error)
    const entered = await signIn(email, password)
    nav(entered.ok ? '/' : '/login', { replace: true })
  }

  async function run(action: () => Promise<void>) {
    setError('')
    setBusy(true)
    try {
      await action()
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    void run(codeSent ? changePassword : sendCode)
  }

  if (isDevSignIn) {
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-sm">
        <p>
          Local sign-in has no password to reset.{' '}
          <TextButton onClick={() => nav('/login')}>Back to sign in</TextButton>
        </p>
      </div>
    )
  }

  return (
    <div className="grid min-h-dvh place-items-center p-6">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4">
        <div className="pb-3">
          <h1 className="text-2xl font-semibold tracking-tight">Reset your password</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">
            {codeSent
              ? `If ${email} has an account, we've sent it a 6-digit code. It can take a minute to arrive.`
              : "We'll email you a code to set a new one."}
          </p>
        </div>

        {codeSent ? (
          <>
            <CodeField value={code} onChange={setCode} />
            <PasswordField label="New password" value={password} onChange={setPassword} isNew />
          </>
        ) : (
          <EmailField value={email} onChange={setEmail} />
        )}

        <FormError>{error}</FormError>
        <Button type="submit" variant="primary" className="w-full" disabled={busy}>
          {busy ? 'One moment…' : codeSent ? 'Set password and sign in' : 'Send code'}
        </Button>

        <p className="flex justify-between text-xs">
          <TextButton onClick={() => nav('/login')}>Back to sign in</TextButton>
          {codeSent && <TextButton onClick={() => run(sendCode)}>Send a new code</TextButton>}
        </p>
      </form>
    </div>
  )
}
