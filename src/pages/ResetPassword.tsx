import { useState, type FormEvent } from 'react'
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
import { AuthHeading, AuthPage } from '@/components/account/AuthPage'
import { Button } from '@/components/ui/Button'
import { useApp } from '@/context/AppContext'
import { isDevSignIn, requestPasswordReset, resetPassword, toEmail } from '@/lib/auth'

export default function ResetPassword() {
  const { signIn } = useApp()
  const nav = useNavigate()
  const [address, setAddress] = useState((useLocation().state as { address?: string } | null)?.address ?? '')
  /** When the last code was asked for. Null while the student is still typing their address. */
  const [sentAt, setSentAt] = useState<number | null>(null)
  const [devCode, setDevCode] = useState<string>()
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function sendCode() {
    const result = await requestPasswordReset(address)
    if (!result.ok) return setError(result.error)
    setCode('')
    setSentAt(Date.now())
    if (isDevSignIn) setDevCode(result.devCode)
  }

  async function changePassword() {
    const result = await resetPassword(address, code, password)
    if (!result.ok) return setError(result.error)
    const entered = await signIn(address, password)
    if (entered.ok) nav('/', { replace: true })
    else nav('/login', { replace: true, state: { address } })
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
    if (!busy) void run(sentAt ? changePassword : sendCode)
  }

  return (
    <AuthPage>
      <form onSubmit={submit} className="space-y-4">
        <AuthHeading key={sentAt ? 'code' : 'address'} title="Reset your password">
          {sentAt ? (
            <>
              If <span className="wrap-anywhere font-medium text-ink">{toEmail(address)}</span> has an account, we’ve
              sent it a <span className="whitespace-nowrap">6-digit</span> code.
            </>
          ) : (
            'We’ll email you a code to set a new one.'
          )}
        </AuthHeading>

        {sentAt ? (
          <>
            {isDevSignIn && <DevCode code={devCode} />}
            <CodeField key={sentAt} value={code} onChange={setCode} />
            <PasswordField label="New password" value={password} onChange={setPassword} isNew />
          </>
        ) : (
          <AddressField value={address} onChange={setAddress} />
        )}

        <FormError>{error}</FormError>
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>
          {busy ? 'One moment…' : sentAt ? 'Set password and sign in' : 'Send code'}
        </Button>

        {sentAt ? (
          <>
            <p className="flex justify-between pt-1 text-xs">
              <TextButton onClick={() => setSentAt(null)}>Change address</TextButton>
              <ResendButton sentAt={sentAt} onClick={() => run(sendCode)} />
            </p>
            <p className="text-xs leading-relaxed text-muted">
              The email can take a minute, and it may be in spam. If none comes, you may have stopped before typing the
              sign-up code.{' '}
              <TextButton onClick={() => nav('/login', { state: { address, signUp: true } })}>
                Create your account
              </TextButton>
            </p>
          </>
        ) : (
          <p className="pt-1 text-xs">
            <TextButton onClick={() => nav('/login', { state: { address } })}>Back to sign in</TextButton>
          </p>
        )}
      </form>
    </AuthPage>
  )
}
