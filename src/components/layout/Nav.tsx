import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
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
  Menu as MenuIcon,
  MessageCircleQuestion,
  MessagesSquare,
  Mic,
  Pencil,
  Settings,
  ShieldCheck,
  Trophy,
  Users,
  X,
} from 'lucide-react'
import { INTERVIEWS_OPEN } from '@shared/interviewsOpen'
import { WaitingCount } from '@/components/friends/WaitingCount'
import { TourOpener } from '@/components/tour/TourOpener'
import { startTour } from '@/components/tour/tour'
import { Button } from '@/components/ui/Button'
import { Menu, menuItem } from '@/components/ui/Menu'
import { Modal } from '@/components/ui/Modal'
import { SlidingMark, useSlidingMark } from '@/components/ui/SlidingMark'
import { ThemeChoice } from '@/components/ui/ThemeChoice'
import { useApp } from '@/context/AppContext'
import { useRole } from '@/context/useRole'
import { ROLE_MAP } from '@/data/roles'
import { cn } from '@/lib/cn'
import { heatmap, intensity } from '@/lib/streak'

/** `also` lists the addresses of pages that are reached from this one. */
type NavItem = { to: string; label: string; icon: typeof House; also?: string }

const HOME: NavItem = { to: '/', label: 'Home', icon: House, also: '/daily' }
const PREPARE: NavItem[] = [
  { to: '/material', label: 'Study material', icon: BookOpen, also: '/study' },
  { to: '/practice', label: 'Practice', icon: Code2 },
  { to: '/questions', label: 'Question bank', icon: Library },
  { to: '/mock-exam', label: 'Mock exams', icon: FileCheck2 },
  ...(INTERVIEWS_OPEN ? [{ to: '/mock-interview', label: 'Mock interviews', icon: Mic }] : []),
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

export const titleFor = (path: string) => TITLES.find(([to]) => under(path, to))?.[1] ?? 'Not found'

/** The page the student is on. A friend's challenge opens at a Mock exams address, but belongs to Friends. */
export function usePlace() {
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
        'relative flex h-8.5 items-center gap-3 rounded-lg px-2.5 text-sm short:h-7.5 shorter:h-7 max-lg:h-11',
        isCurrent ? 'font-semibold text-nav-ink' : 'text-nav-ink hover:bg-nav-line/60',
      )}
    >
      <SlidingMark on={isCurrent} className="rounded-lg bg-nav-on" />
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
      <div className={twoAcross}>{children}</div>
    </div>
  )
}

function RoleSwitcher({ className, panelClass }: { className?: string; panelClass: string }) {
  const { profile } = useApp()
  const { role, choose } = useRole()
  const switcher = cn(
    onNav,
    'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-nav-line/60 max-lg:py-0.5',
  )

  if (!role) {
    return (
      <Link to="/" className={cn(switcher, className, 'text-sm font-semibold text-nav-ink max-lg:min-h-11')}>
        Choose your roles
      </Link>
    )
  }
  return (
    <Menu
      label={`Preparing for ${role.label}. Change role`}
      className={className}
      triggerClass={switcher}
      panelClass={panelClass}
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
  )
}

/** With an odd number the last one takes the whole row, like Home and Assistant. */
const twoAcross = 'max-sm:grid max-sm:grid-cols-2 max-sm:gap-x-1.5 max-sm:*:last:odd:col-span-2'

/** The switcher and the pages it changes, in one panel, so it is clear what a role applies to. */
function Prepare({ hasSwitcher }: { hasSwitcher: boolean }) {
  return (
    <div className="relative -mx-1.5 p-1.5">
      {/* Under the mark of the current page, which slides in and out of the panel. */}
      <span aria-hidden className="absolute inset-0 -z-20 rounded-xl bg-nav-2" />
      {hasSwitcher ? (
        <RoleSwitcher className="mb-1" panelClass="inset-x-0 mt-1 origin-top" />
      ) : (
        <p className="px-2.5 pb-1 text-2xs text-nav-muted">Prepare</p>
      )}
      <div className={twoAcross}>
        {PREPARE.map((item) => (
          <NavRow key={item.to} {...item} />
        ))}
      </div>
    </div>
  )
}

/** Settles into place when it changes while they look, and not when the page opens. */
function Settling({ text }: { text: string }) {
  const [first] = useState(text)
  return (
    <span key={text} className={cn(text !== first && 'anim-in')}>
      {text}
    </span>
  )
}

function StreakPanel() {
  const { streak, dailyGoal, activity } = useApp()
  const cells = heatmap(activity, 14)

  return (
    <section aria-label="Streak" className="px-2.5">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-nav-ink">
        {streak.current > 0 && <Flame className="size-4 text-nav-muted" />}
        <Settling text={streak.current > 0 ? `${streak.current}-day streak` : streak.best > 0 ? 'No streak right now' : 'No streak yet'} />
        {streak.best > streak.current && (
          <span className="ml-auto text-2xs font-normal text-nav-muted">Best {streak.best}</span>
        )}
      </p>

      <div className="mt-2 flex gap-1 shorter:hidden max-sm:hidden" aria-hidden>
        {cells.map((c, i) => {
          const level = intensity(c.count, dailyGoal)
          return (
            <span
              key={c.key}
              title={`${c.date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}: ${c.count} done`}
              className={cn(
                'h-3 flex-1 rounded-xs transition-colors duration-300',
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

function Account() {
  const { profile, signOut } = useApp()
  const [confirmOut, setConfirmOut] = useState(false)

  return (
    <>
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
        {/* The menu stays open, so that they can compare. */}
        <div onClick={(e) => e.stopPropagation()}>
          <ThemeChoice className="my-1.5" />
        </div>
        <button type="button" onClick={() => setConfirmOut(true)} className={menuItem}>
          <LogOut className="size-4 text-muted" /> Log out
        </button>
      </Menu>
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
    </>
  )
}

/** What the sidebar and the phone's menu have in common. `hasSwitcher` is off where the bar above has it. */
function Contents({ hasSwitcher }: { hasSwitcher: boolean }) {
  const { isAdmin } = useApp()
  const list = useSlidingMark(usePlace())
  return (
    <>
      <nav
        ref={list}
        aria-label="Main"
        className="no-scrollbar isolate -mx-1.5 min-h-0 flex-1 space-y-4.5 overflow-y-auto px-1.5 max-lg:overscroll-contain short:space-y-2 max-sm:space-y-2.5 low:flex-none low:overflow-visible"
      >
        <NavRow {...HOME} />
        <Prepare hasSwitcher={hasSwitcher} />
        <NavGroup label="Companies">
          {COMPANIES.map((item) => (
            <NavRow key={item.to} {...item} />
          ))}
        </NavGroup>
        <NavRow {...ASSISTANT} />
        <NavGroup label="People">
          <NavRow {...FORUM} />
          <NavRow {...FRIENDS}><WaitingCount /></NavRow>
        </NavGroup>
        {isAdmin && <NavRow {...ADMIN} />}
      </nav>

      <div className="space-y-2.5 border-t border-nav-line pt-3">
        <StreakPanel />
        <Account />
      </div>
    </>
  )
}

export function Sidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 flex w-60 flex-col gap-2.5 bg-nav p-3">
      <Link to="/" className={cn(onNav, 'rounded-lg px-2.5 py-1.5')}>
        <span className="block text-base font-bold text-nav-ink">Internship Prep</span>
        <span className="block text-2xs text-nav-muted shorter:hidden">IIT Madras</span>
      </Link>
      <Contents hasSwitcher />
    </aside>
  )
}

/**
 * On a phone, for the bar at the top: a button, and the menu it opens under the bar. The tour opens it too, since that
 * is where everything it points at is. Give it the address as its `key`, so that a new page closes it.
 */
export function PhoneMenu({ inBarWithRole = false }: { inBarWithRole?: boolean }) {
  const [open, setOpen] = useState<false | 'pressed' | 'tour'>(false)
  const button = useRef<HTMLButtonElement>(null)

  const close = () => {
    button.current?.focus()
    setOpen(false)
  }

  return (
    <div
      // Never covers what the keyboard has moved on to. The tour, which closes the menu itself, may hand focus back.
      onBlur={(e) => {
        if (e.relatedTarget?.closest('main') && !e.target.closest('dialog')) setOpen(false)
      }}
      onKeyDown={(e) => e.key === 'Escape' && open && close()}
    >
      <button
        ref={button}
        type="button"
        aria-expanded={!!open}
        aria-controls="menu"
        onClick={() => setOpen((o) => !o && 'pressed')}
        className={cn(onNav, 'flex h-11 items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-nav-ink hover:bg-nav-2')}
      >
        {open ? <X className="size-5" /> : <MenuIcon className="size-5" />}
        <span className={cn(!inBarWithRole && 'max-sm:sr-only')}>Menu</span>
        {!open && <WaitingCount />}
      </button>

      {open && (
        <>
          <div className="anim-fade fixed inset-x-0 bottom-0 top-(--bar) z-30 bg-scrim" onClick={close} />
          <aside
            id="menu"
            // A link to the page they are on changes no address.
            onClick={(e) => (e.target as Element).closest('a') && setOpen(false)}
            className={cn(
              // The tour measures what is in it as it opens.
              open === 'pressed' ? 'anim-side' : 'anim-fade',
              'fixed bottom-0 left-0 top-(--bar) z-30 flex w-full flex-col gap-2.5 bg-nav px-3 pb-[calc(0.75rem+var(--safe-bottom))] pt-1',
              'sm:w-80 sm:pl-[max(0.75rem,env(safe-area-inset-left))] low:scroll-py-4 low:overflow-y-auto low:overscroll-contain',
            )}
          >
            <Contents hasSwitcher={!inBarWithRole} />
          </aside>
        </>
      )}

      <TourOpener onOpen={() => setOpen('tour')} onClose={close} />
    </div>
  )
}

/** Instead of the sidebar on a phone: the way to every page, and the role they prepare for, always in sight. */
export function PhoneBar() {
  const { pathname } = useLocation()
  return (
    <header
      data-bar
      className="sticky top-0 z-30 flex h-(--bar) items-center justify-between gap-3 bg-nav px-[calc(var(--edge)-0.625rem)] pt-[env(safe-area-inset-top)]"
    >
      <PhoneMenu key={pathname} inBarWithRole />
      <RoleSwitcher className="min-w-0" panelClass="right-0 mt-1 w-60 origin-top-right" />
    </header>
  )
}
