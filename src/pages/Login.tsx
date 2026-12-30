/**
 * Two-type login page:
 *   - Student: sign in or create an account with an @smail.iitm.ac.in email & password
 *     (stored hashed in Neon PostgreSQL via the FastAPI backend).
 *   - Admin: sign in with username `admin` and password `admin123` to unlock `/admin`.
 */

import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Rocket,
  Eye,
  EyeOff,
  AlertCircle,
  ArrowRight,
  BookMarked,
  Mic,
  Trophy,
  FileCheck2,
  MessagesSquare,
  Sparkles,
  Check,
  ShieldCheck,
  GraduationCap,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input, Label } from '@/components/ui/Field'
import { Badge } from '@/components/ui/Badge'
import { DEMO_PASS, DEMO_USER, useApp } from '@/context/AppContext'
import {
  INSTITUTE_DOMAIN,
  emailProblem,
  passwordChecks,
} from '@/lib/auth'
import { cn } from '@/lib/cn'

const HIGHLIGHTS = [
  { icon: Sparkles, title: 'Role-aware prep tracks', body: 'Quant, SDE, Finance, Consult, AI/ML, FMCG and Core, each with its own curated material.' },
  { icon: FileCheck2, title: 'AI resume scoring', body: 'Score out of 100 against the profile you are targeting, with concrete rewrites.' },
  { icon: BookMarked, title: 'Blue Book', body: 'Every company from the Placement Cell\u2019s Blue Books \u2014 the rounds, who was eligible, and what students said about each process.' },
  { icon: Mic, title: 'Mock interviews & exams', body: 'Round-by-round practice with feedback, solo or head-to-head against friends.' },
  { icon: Trophy, title: 'Competition radar', body: 'Unstop, Codeforces and insti mails filtered to the roles you actually care about.' },
  { icon: MessagesSquare, title: 'Peer forum', body: 'Interview experiences from the batch above you, moderated and searchable.' },
]

type LoginType = 'student' | 'admin'
type StudentMode = 'signin' | 'signup'

/** Live checklist under the password field, so rules are visible while typing. */
function PasswordRules({ password }: { password: string }) {
  if (!password) return null
  return (
    <ul className="anim-in mt-2 space-y-1">
      {passwordChecks(password).map((rule) => (
        <li
          key={rule.label}
          className={cn(
            'flex items-center gap-1.5 text-[11px]',
            rule.met ? 'text-accent' : 'text-muted',
          )}
        >
          <span
            className={cn(
              'grid size-3.5 shrink-0 place-items-center rounded-full border',
              rule.met ? 'border-accent bg-accent text-accent-fg' : 'border-line',
            )}
          >
            {rule.met && <Check className="size-2.5" strokeWidth={3.5} />}
          </span>
          {rule.label}
        </li>
      ))}
    </ul>
  )
}

export default function Login() {
  const { signInStudent, signUpStudent, signInAdmin } = useApp()
  const nav = useNavigate()

  const [loginType, setLoginType] = useState<LoginType>('student')
  const [studentMode, setStudentMode] = useState<StudentMode>('signin')

  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [username, setUsername] = useState('')
  const [pass, setPass] = useState('')
  const [show, setShow] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const switchType = (next: LoginType) => {
    setLoginType(next)
    setErr('')
    setPass('')
  }

  const switchStudentMode = (next: StudentMode) => {
    setStudentMode(next)
    setErr('')
    setPass('')
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setErr('')
    setBusy(true)
    try {
      if (loginType === 'admin') {
        const res = await signInAdmin(username, pass)
        if (!res.ok) setErr(res.error ?? 'Could not sign in as admin.')
        else nav('/')
        return
      }

      if (studentMode === 'signin') {
        const res = await signInStudent(email, pass)
        if (!res.ok) setErr(res.error ?? 'Could not sign in.')
        else nav('/')
        return
      }

      const res = await signUpStudent({ email, password: pass, name })
      if (!res.ok) setErr(res.error ?? 'Could not create account.')
      else nav('/')
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const heading =
    loginType === 'admin'
      ? { title: 'Admin sign in', sub: 'Access the Admin portal, question bank and moderation tools.' }
      : studentMode === 'signin'
        ? { title: 'Student sign in', sub: `Sign in with your @${INSTITUTE_DOMAIN} email.` }
        : { title: 'Create student account', sub: `Open to @${INSTITUTE_DOMAIN} addresses.` }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      {/* left: the pitch */}
      <div className="relative hidden flex-col justify-between bg-nav p-10 text-nav-ink lg:flex xl:p-14">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-nav-accent text-nav">
            <Rocket className="size-5" strokeWidth={2.4} />
          </span>
          <div>
            <div className="text-sm font-semibold tracking-tight">Internship Preparation Drive</div>
            <div className="text-[10px] uppercase tracking-[0.18em] text-nav-accent">IIT Madras</div>
          </div>
        </div>

        <div className="max-w-lg">
          <h1 className="text-4xl font-semibold leading-[1.1] tracking-tight xl:text-5xl">
            Everything you need for
            <span className="text-nav-accent"> intern season</span>, in one place.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-nav-muted">
            Built by seniors who went through it, for the batch going through it next. Pick your
            target profiles and the platform shapes itself around them.
          </p>

          <div className="stagger mt-9 grid gap-x-8 gap-y-5 sm:grid-cols-2">
            {HIGHLIGHTS.map(({ icon: Icon, title, body }) => (
              <div key={title} className="flex gap-3">
                <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-nav-accent/12 text-nav-accent">
                  <Icon className="size-3.5" />
                </span>
                <div>
                  <p className="text-[13px] font-medium">{title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-nav-muted">{body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-6 text-xs text-nav-muted">
          <span><b className="tabular-nums text-nav-ink">1,240+</b> students</span>
          <span><b className="tabular-nums text-nav-ink">15</b> companies analysed</span>
          <span><b className="tabular-nums text-nav-ink">7</b> prep tracks</span>
        </div>
      </div>

      {/* right: the form */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="anim-in w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <span className="grid size-11 place-items-center rounded-xl bg-nav text-nav-accent">
              <Rocket className="size-5" strokeWidth={2.4} />
            </span>
            <h1 className="mt-4 text-2xl font-semibold tracking-tight">
              Internship Preparation Drive
            </h1>
            <p className="mt-1 text-sm text-muted">IIT Madras · prep platform for the next batch</p>
          </div>

          <div className="hidden lg:block">
            <h2 className="text-2xl font-semibold tracking-tight">{heading.title}</h2>
            <p className="mt-1 text-sm text-muted">{heading.sub}</p>
          </div>

          {/* Account type selector */}
          <div
            role="tablist"
            aria-label="Account type"
            className="mt-6 grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface-2 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={loginType === 'student'}
              onClick={() => switchType('student')}
              className={cn(
                'flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-all duration-200',
                loginType === 'student'
                  ? 'bg-surface text-ink shadow-sm'
                  : 'text-muted hover:text-ink',
              )}
            >
              <GraduationCap className="size-3.5" />
              Student
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={loginType === 'admin'}
              onClick={() => switchType('admin')}
              className={cn(
                'flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-all duration-200',
                loginType === 'admin'
                  ? 'bg-surface text-ink shadow-sm'
                  : 'text-muted hover:text-ink',
              )}
            >
              <ShieldCheck className="size-3.5" />
              Admin
            </button>
          </div>

          <form onSubmit={submit} className="mt-6 space-y-4">
            {loginType === 'student' ? (
              <>
                {studentMode === 'signup' && (
                  <div>
                    <Label>Full name</Label>
                    <Input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your name"
                      autoComplete="name"
                      required
                    />
                  </div>
                )}

                <div>
                  <Label>Institute email</Label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={`me23b042@${INSTITUTE_DOMAIN}`}
                    autoComplete={studentMode === 'signup' ? 'email' : 'username'}
                    aria-invalid={Boolean(err)}
                    autoFocus
                    required
                  />
                  {studentMode === 'signup' && email && emailProblem(email) && (
                    <p className="mt-1.5 text-[11px] text-danger">{emailProblem(email)}</p>
                  )}
                </div>
              </>
            ) : (
              <div>
                <Label>Admin username</Label>
                <Input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  autoComplete="username"
                  aria-invalid={Boolean(err)}
                  autoFocus
                  required
                />
              </div>
            )}

            <div>
              <Label>Password</Label>
              <div className="relative">
                <Input
                  type={show ? 'text' : 'password'}
                  value={pass}
                  onChange={(e) => setPass(e.target.value)}
                  placeholder="••••••••"
                  autoComplete={
                    loginType === 'student' && studentMode === 'signup'
                      ? 'new-password'
                      : 'current-password'
                  }
                  className="pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted hover:text-ink"
                  aria-label={show ? 'Hide password' : 'Show password'}
                >
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              {loginType === 'student' && studentMode === 'signup' && (
                <PasswordRules password={pass} />
              )}
            </div>

            {err && (
              <div className="anim-in flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/8 px-3 py-2.5 text-xs text-danger">
                <AlertCircle className="mt-px size-4 shrink-0" />
                <span>{err}</span>
              </div>
            )}

            <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>
              {busy
                ? 'Working…'
                : loginType === 'admin'
                  ? 'Sign in as admin'
                  : studentMode === 'signin'
                    ? 'Sign in'
                    : 'Create account'}
              {!busy && <ArrowRight className="size-4" />}
            </Button>
          </form>

          {loginType === 'admin' ? (
            <button
              type="button"
              onClick={() => {
                setUsername(DEMO_USER)
                setPass(DEMO_PASS)
                setErr('')
              }}
              className="mt-4 flex w-full items-center justify-between rounded-xl border border-dashed border-accent/35 bg-accent-soft px-3.5 py-3 text-left transition-colors hover:border-accent/60"
            >
              <div>
                <p className="text-xs font-medium text-accent">Admin credentials</p>
                <p className="mt-0.5 font-mono text-[11px] text-muted">
                  {DEMO_USER} / {DEMO_PASS}
                </p>
              </div>
              <Badge tone="accent">Tap to fill</Badge>
            </button>
          ) : (
            <div className="mt-6 text-center text-xs text-muted">
              {studentMode === 'signin' ? (
                <>
                  New here?{' '}
                  <button
                    type="button"
                    onClick={() => switchStudentMode('signup')}
                    className="font-medium text-accent hover:underline"
                  >
                    Create a student account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchStudentMode('signin')}
                    className="font-medium text-accent hover:underline"
                  >
                    Sign in
                  </button>
                </>
              )}
            </div>
          )}

          <p className="mt-6 flex items-start gap-2 rounded-xl border border-line px-3.5 py-2.5 text-[11px] leading-relaxed text-muted">
            <ShieldCheck className="mt-px size-3.5 shrink-0 text-accent" />
            {loginType === 'student' ? (
              <>
                One account per <span className="font-mono">@{INSTITUTE_DOMAIN}</span> email and
                roll number. Passwords are hashed on the FastAPI backend and stored in Neon
                PostgreSQL.
              </>
            ) : (
              <>
                Admin sign-in grants access to the <span className="font-mono">/admin</span>{' '}
                question bank and moderation portal.
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  )
}
