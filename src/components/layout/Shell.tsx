import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import {
  BookMarked,
  BookOpen,
  Check,
  ChevronsUpDown,
  Code2,
  Compass,
  FileCheck2,
  Flame,
  History,
  House,
  Library,
  LogOut,
  Map,
  MessageCircleQuestion,
  MessagesSquare,
  Mic,
  Pencil,
  Settings,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react'
import { Tour } from '@/components/tour/TourSteps'
import { startTour } from '@/components/tour/tour'
import { Button } from '@/components/ui/Button'
import { Menu, menuItem } from '@/components/ui/Menu'
import { Modal } from '@/components/ui/Modal'
import { useApp } from '@/context/AppContext'
import { useChallenges } from '@/context/ChallengesContext'
import { useRole } from '@/context/useRole'
import { ROLE_MAP } from '@/data/roles'
import { cn } from '@/lib/cn'
import { heatmap, intensity } from '@/lib/streak'
import { ErrorBoundary } from './ErrorBoundary'
import { Loading } from './Loading'

/** `also` lists the addresses of pages that are reached from this one. */
type NavItem = { to: string; label: string; icon: typeof House; also?: string }

const HOME: NavItem = { to: '/', label: 'Home', icon: House, also: '/daily' }
const PREPARE: NavItem[] = [
  { to: '/material', label: 'Study material', icon: BookOpen, also: '/study' },
  { to: '/practice', label: 'Practice', icon: Code2 },
  { to: '/questions', label: 'Question bank', icon: Library },
  { to: '/mock-exam', label: 'Mock exams', icon: FileCheck2 },
  { to: '/mock-interview', label: 'Mock interviews', icon: Mic },
  { to: '/attempts', label: 'My attempts', icon: History },
]
const COMPANIES: NavItem[] = [
  { to: '/blue-book', label: 'Blue Book', icon: BookMarked },
  { to: '/competitions', label: 'Competitions', icon: Trophy },
]
const ASSISTANT: NavItem = { to: '/assistant', label: 'Assistant', icon: MessageCircleQuestion }
const FORUM: NavItem = { to: '/forum', label: 'Forum', icon: MessagesSquare }
const FRIENDS: NavItem = { to: '/friends', label: 'Friends', icon: Users }
const ADMIN: NavItem = { to: '/admin', label: 'Admin', icon: ShieldCheck }

const TITLES: [string, string][] = [
  ...[HOME, ...PREPARE, ...COMPANIES, ASSISTANT, FORUM, FRIENDS, ADMIN].map(({ to, label }): [string, string] => [to, label]),
  ['/daily', 'Today’s question'],
  ['/profile', 'Profile and settings'],
  ['/study', 'Study tracker'],
  ['/guide', 'Site guide'],
]

const under = (path: string, to: string) => path === to || (to !== '/' && path.startsWith(`${to}/`))

const titleFor = (path: string) => TITLES.find(([to]) => under(path, to))?.[1] ?? 'Not found'

/** The page the student is on. A friend's challenge opens at a Mock exams address, but belongs to Friends. */
function usePlace() {
  const { pathname, search } = useLocation()
  return pathname === '/mock-exam' && new URLSearchParams(search).has('challenge') ? FRIENDS.to : pathname
}

const onNav = 'outline-offset-[-2px] outline-nav-accent transition-colors duration-150'

function NavRow({ to, label, icon: Icon, also, children }: NavItem & { children?: ReactNode }) {
  const { pathname } = useLocation()
  const place = usePlace()
  const isCurrent = under(place, to) || (!!also && under(place, also))
  const isPage = isCurrent && pathname === to
  const link = useRef<HTMLAnchorElement>(null)

  // In a very short window the list scrolls, and the current page could be out of sight.
  useEffect(() => {
    if (isCurrent) link.current?.scrollIntoView({ block: 'nearest' })
  }, [isCurrent])

  return (
    <Link
      ref={link}
      to={to}
      aria-current={isPage ? 'page' : isCurrent ? 'true' : undefined}
      className={cn(
        onNav,
        'flex h-8.5 items-center gap-3 rounded-lg px-2.5 text-sm short:h-7.5 shorter:h-7',
        isCurrent ? 'bg-nav-on font-semibold text-nav-ink' : 'text-nav-ink hover:bg-nav-line/60',
      )}
    >
      <Icon className={cn('size-4 shrink-0', isCurrent ? 'text-nav-accent' : 'text-nav-muted')} />
      <span className="truncate">{label}</span>
      {children}
    </Link>
  )
}

function NavGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="px-2.5 pb-1 text-2xs text-nav-muted">{label}</p>
      {children}
    </div>
  )
}

function FriendsRow() {
  const { waiting } = useChallenges()
  return (
    <NavRow {...FRIENDS}>
      {waiting > 0 && (
        <span className="ml-auto min-w-5 rounded-full bg-nav-accent px-1.5 text-center text-2xs font-semibold tabular-nums text-accent-fg">
          {waiting}
          <span className="sr-only"> {waiting === 1 ? 'challenge' : 'challenges'} to answer or start</span>
        </span>
      )}
    </NavRow>
  )
}

/** The switcher and the pages it changes, in one panel, so it is clear what a role applies to. */
function Prepare() {
  const { profile } = useApp()
  const { role, choose } = useRole()
  const switcher = cn(
    onNav,
    'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-nav-line/60',
  )

  return (
    <div className="-mx-1.5 rounded-xl bg-nav-2 p-1.5">
      {role ? (
        <Menu
          label={`Preparing for ${role.label}. Change role`}
          className="mb-1"
          triggerClass={switcher}
          panelClass="inset-x-0 mt-1 origin-top"
          trigger={
            <>
              <span className="min-w-0">
                <span className="block text-2xs text-nav-muted">Preparing for</span>
                <span className="block truncate text-base font-semibold text-nav-ink">{role.label}</span>
              </span>
              <ChevronsUpDown className="size-4 shrink-0 text-nav-muted" />
            </>
          }
        >
          {profile.targetRoles.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === role.id}
              onClick={() => choose(id)}
              className={cn(menuItem, id === role.id && 'font-semibold')}
            >
              <span className="flex-1">{ROLE_MAP[id].label}</span>
              {id === role.id && <Check className="size-4 shrink-0" />}
            </button>
          ))}
          <Link to="/profile" className={cn(menuItem, 'mt-1.5 text-muted')}>
            <Pencil className="size-4" /> Edit roles
          </Link>
        </Menu>
      ) : (
        <Link to="/" className={cn(switcher, 'mb-1 text-sm font-semibold text-nav-ink')}>
          Choose your roles
        </Link>
      )}
      {PREPARE.map((item) => (
        <NavRow key={item.to} {...item} />
      ))}
    </div>
  )
}

function StreakPanel() {
  const { streak, dailyGoal, activity } = useApp()
  const cells = heatmap(activity, 14)

  return (
    <section aria-label="Streak" className="px-2.5">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-nav-ink">
        {streak.current > 0 && <Flame className="size-4 text-nav-muted" />}
        {streak.current > 0 ? `${streak.current}-day streak` : 'No streak yet'}
        {streak.best > streak.current && (
          <span className="ml-auto text-2xs font-normal text-nav-muted">Best {streak.best}</span>
        )}
      </p>

      <div className="mt-2 flex gap-1 shorter:hidden" aria-hidden>
        {cells.map((c, i) => {
          const level = intensity(c.count, dailyGoal)
          return (
            <span
              key={c.key}
              title={`${c.date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}: ${c.count} done`}
              className={cn(
                'h-3 flex-1 rounded-xs',
                level === 0 && 'bg-nav-line',
                level === 1 && 'bg-nav-muted/35',
                level === 2 && 'bg-nav-muted/65',
                level === 3 && 'bg-nav-muted',
                i === cells.length - 1 && level === 0 && 'outline outline-nav-muted',
              )}
            />
          )
        })}
      </div>

      <p className="mt-1.5 text-2xs text-nav-muted shorter:hidden">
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

  return (
    <Menu
      label={`Account: ${profile.name}`}
      triggerClass={cn(
        onNav,
        'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-nav-2',
      )}
      panelClass="inset-x-0 bottom-full mb-1 origin-bottom"
      trigger={
        <>
          <span className="min-w-0">
            <span className="block truncate text-xs font-medium text-nav-ink">{profile.name}</span>
            {profile.name !== profile.rollNo && (
              <span className="block truncate text-2xs text-nav-muted">{profile.rollNo}</span>
            )}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 text-nav-muted" />
        </>
      }
    >
      <Link to="/profile" className={menuItem}>
        <Settings className="size-4 text-muted" /> Profile and settings
      </Link>
      <button type="button" onClick={() => startTour()} className={menuItem}>
        <Map className="size-4 text-muted" /> Take the tour
      </button>
      <Link to="/guide" className={menuItem}>
        <Compass className="size-4 text-muted" /> Site guide
      </Link>
      <button type="button" onClick={onSignOut} className={menuItem}>
        <LogOut className="size-4 text-muted" /> Log out
      </button>
    </Menu>
  )
}

export default function Shell() {
  const { isAdmin, signOut } = useApp()
  const [confirmOut, setConfirmOut] = useState(false)
  const { pathname } = useLocation()
  const place = usePlace()

  useEffect(() => {
    window.scrollTo(0, 0)
    document.title = `${titleFor(place)} · Internship Prep`
  }, [pathname, place])

  return (
    <div className="min-h-dvh">
      <a
        href="#content"
        className="fixed left-64 top-3 z-50 -translate-y-20 rounded-lg bg-accent px-3 py-2 text-sm font-medium text-accent-fg focus:translate-y-0"
      >
        Skip to content
      </a>

      <aside className="fixed inset-y-0 left-0 z-30 flex w-60 flex-col gap-2.5 bg-nav p-3">
        <Link to="/" className={cn(onNav, 'rounded-lg px-2.5 py-1.5')}>
          <span className="block text-base font-bold text-nav-ink">Internship Prep</span>
          <span className="block text-2xs text-nav-muted shorter:hidden">IIT Madras</span>
        </Link>

        <nav aria-label="Main" className="no-scrollbar -mx-1.5 min-h-0 flex-1 space-y-4.5 overflow-y-auto px-1.5 short:space-y-2">
          <NavRow {...HOME} />
          <Prepare />
          <NavGroup label="Companies">
            {COMPANIES.map((item) => (
              <NavRow key={item.to} {...item} />
            ))}
          </NavGroup>
          <NavRow {...ASSISTANT} />
          <NavGroup label="People">
            <NavRow {...FORUM} />
            <FriendsRow />
          </NavGroup>
          {isAdmin && <NavRow {...ADMIN} />}
        </nav>

        <div className="space-y-2.5 border-t border-nav-line pt-3">
          <StreakPanel />
          <Account onSignOut={() => setConfirmOut(true)} />
        </div>
      </aside>

      <main id="content" tabIndex={-1} className="pl-60 outline-none">
        <div className="mx-auto max-w-[90rem] px-12 py-10">
          <ErrorBoundary key={pathname}>
            <Suspense fallback={<Loading />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </div>
      </main>

      {/* A new page closes it. */}
      <Tour key={pathname} />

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
