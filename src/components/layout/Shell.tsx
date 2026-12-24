import { Suspense, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  BookMarked,
  Code2,
  FileCheck2,
  Flame,
  LayoutDashboard,
  Library,
  LogOut,
  MessageCircleQuestion,
  MessagesSquare,
  Mic,
  Rocket,
  ShieldCheck,
  Trophy,
  Users,
  Zap,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { useApp } from '@/context/AppContext'
import { cn } from '@/lib/cn'
import { heatmap, intensity } from '@/lib/streak'
import { ErrorBoundary } from './ErrorBoundary'
import { Loading } from './Loading'

type NavItem = { to: string; label: string; icon: typeof LayoutDashboard }

const NAV: { label?: string; items: NavItem[] }[] = [
  {
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/daily', label: "Today's challenge", icon: Zap },
    ],
  },
  {
    label: 'Prepare',
    items: [
      { to: '/practice', label: 'Practice', icon: Code2 },
      { to: '/questions', label: 'Question bank', icon: Library },
      { to: '/mock-exam', label: 'Mock exam', icon: FileCheck2 },
      { to: '/mock-interview', label: 'Mock interview', icon: Mic },
    ],
  },
  {
    label: 'Opportunities',
    items: [
      { to: '/blue-book', label: 'Blue Book', icon: BookMarked },
      { to: '/competitions', label: 'Competitions', icon: Trophy },
      { to: '/assistant', label: 'Assistant', icon: MessageCircleQuestion },
    ],
  },
  {
    label: 'People',
    items: [
      { to: '/forum', label: 'Forum', icon: MessagesSquare },
      { to: '/friends', label: 'Friends', icon: Users },
    ],
  },
]

const ADMIN: NavItem = { to: '/admin', label: 'Admin', icon: ShieldCheck }

const TITLES: [string, string][] = [
  ...[...NAV.flatMap((group) => group.items), ADMIN].map(({ to, label }): [string, string] => [to, label]),
  ['/profile', 'Profile'],
  ['/study', 'Study tracker'],
]

function titleFor(path: string) {
  const match = TITLES.find(([to]) => path === to || (to !== '/' && path.startsWith(`${to}/`)))
  return match?.[1] ?? 'Not found'
}

function NavLinkRow({ to, label, icon: Icon }: NavItem) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        cn(
          'flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-sm outline-offset-[-2px] outline-nav-accent transition-colors duration-150',
          isActive
            ? 'bg-nav-2 font-medium text-nav-ink [&>svg]:text-nav-accent'
            : 'text-nav-muted hover:text-nav-ink',
        )
      }
    >
      <Icon className="size-4 shrink-0" />
      <span className="truncate">{label}</span>
    </NavLink>
  )
}

/** Leaves room for every link when the window is shorter than about 700 px. */
const hideWhenShort = '[@media(max-height:43rem)]:hidden'

function StreakPanel() {
  const { streak, dailyGoal, activity } = useApp()
  const cells = heatmap(activity, 14)

  return (
    <section aria-label="Streak" className="rounded-xl border border-nav-line p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-medium text-nav-ink">
          {streak.current > 0 && <Flame className="size-3.5 text-nav-accent" />}
          {streak.current > 0 ? `${streak.current}-day streak` : 'No streak yet'}
        </p>
        {streak.best > streak.current && (
          <p className="text-2xs tabular-nums text-nav-muted">Best {streak.best}</p>
        )}
      </div>

      <div className={cn('mt-2.5 flex gap-1', hideWhenShort)} aria-hidden>
        {cells.map((c, i) => {
          const level = intensity(c.count, dailyGoal)
          return (
            <span
              key={c.key}
              title={`${c.date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}: ${c.count} done`}
              className={cn(
                'h-3 flex-1 rounded-xs',
                level === 0 && 'bg-nav-line',
                level === 1 && 'bg-nav-accent/35',
                level === 2 && 'bg-nav-accent/65',
                level === 3 && 'bg-nav-accent',
                i === cells.length - 1 && level === 0 && 'outline outline-nav-accent',
              )}
            />
          )
        })}
      </div>

      <p className={cn('mt-2.5 text-2xs text-nav-muted', hideWhenShort)}>
        {streak.todayCount > 0
          ? `${streak.todayCount} done today, goal ${dailyGoal}`
          : streak.current > 0
            ? 'Do one thing today to keep it.'
            : 'Do one thing today to start.'}
      </p>
    </section>
  )
}

function Account({ onSignOut }: { onSignOut: () => void }) {
  const { profile } = useApp()
  const initials = profile.name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <div className="flex items-center gap-1">
      <Link
        to="/profile"
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1.5 outline-offset-[-2px] outline-nav-accent transition-colors duration-150 hover:bg-nav-2"
      >
        <span
          aria-hidden
          className="grid size-8 shrink-0 place-items-center rounded-full bg-nav-line text-2xs font-semibold text-nav-ink"
        >
          {initials}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-xs font-medium text-nav-ink">{profile.name}</span>
          <span className="block truncate text-2xs text-nav-muted">Profile and settings</span>
        </span>
      </Link>
      <button
        type="button"
        onClick={onSignOut}
        aria-label="Log out"
        title="Log out"
        className="grid size-8 shrink-0 place-items-center rounded-lg text-nav-muted outline-offset-[-2px] outline-nav-accent transition-colors duration-150 hover:bg-nav-2 hover:text-nav-ink"
      >
        <LogOut className="size-4" />
      </button>
    </div>
  )
}

export default function Shell() {
  const { isAdmin, signOut } = useApp()
  const [confirmOut, setConfirmOut] = useState(false)
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo(0, 0)
    document.title = `${titleFor(pathname)} · Internship Prep`
  }, [pathname])

  return (
    <div className="min-h-dvh">
      <a
        href="#content"
        className="fixed left-60 top-3 z-50 -translate-y-20 rounded-lg bg-accent px-3 py-2 text-sm font-medium text-accent-fg focus:translate-y-0"
      >
        Skip to content
      </a>

      <aside className="fixed inset-y-0 left-0 z-30 flex w-56 flex-col gap-3 bg-nav p-3">
        <Link to="/" className="flex items-center gap-2.5 rounded-lg p-1.5 outline-nav-accent">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-nav-accent text-nav">
            <Rocket className="size-4" strokeWidth={2.4} />
          </span>
          <span>
            <span className="block text-sm font-semibold text-nav-ink">Internship Prep</span>
            <span className="block text-2xs text-nav-muted">IIT Madras</span>
          </span>
        </Link>

        <nav aria-label="Main" className="scroll-thin min-h-0 flex-1 space-y-3 overflow-y-auto">
          {NAV.map((group) => (
            <div key={group.label ?? 'today'}>
              {group.label && <p className="px-2.5 pb-1 text-2xs text-nav-muted">{group.label}</p>}
              {group.items.map((item) => (
                <NavLinkRow key={item.to} {...item} />
              ))}
            </div>
          ))}
          {isAdmin && <NavLinkRow {...ADMIN} />}
        </nav>

        <StreakPanel />
        <Account onSignOut={() => setConfirmOut(true)} />
      </aside>

      <main id="content" tabIndex={-1} className="pl-56 outline-none">
        <div className="mx-auto max-w-7xl px-8 py-8">
          <ErrorBoundary key={pathname}>
            <Suspense fallback={<Loading />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </div>
      </main>

      <Modal
        open={confirmOut}
        onClose={() => setConfirmOut(false)}
        title="Log out?"
        sub="You will need to sign in again to see your progress."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmOut(false)}>
              Stay signed in
            </Button>
            <Button variant="danger" onClick={signOut}>
              Log out
            </Button>
          </>
        }
      />
    </div>
  )
}
