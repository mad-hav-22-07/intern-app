import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { X } from 'lucide-react'
import type { ExamPaper } from '@shared/contracts/exams'
import type { Challenge } from '@shared/contracts/friends'
import { Button, buttonClass } from '@/components/ui/Button'
import { useApp } from '@/context/AppContext'
import { useChallenges, useNow } from '@/context/ChallengesContext'
import { browserNotices } from '@/lib/browserNotices'
import { ON_CLOCK, useOnClock } from '@/lib/onClock'
import { isRaised, raise } from '@/lib/tabs'
import { clock } from '@/lib/time'
import { dayAndTime, opensWhen, startWhen, statusLine } from './challengeState'
import { freeCorner } from './freeCorner'
import { takeUnseen, unseen, type Notice, type NoticeKind } from './notices'
import { findPaper, scoreLine, titleOf } from './papers'
import { useApi } from './useApi'

/** Raised by every tab of the site that is on screen. */
const ON_SCREEN = 'ipd.screen'
/** How long a tab on screen leaves it to the one the student is in. */
const POLITE_MS = 1000
const HOUR_MS = 3_600_000

const onVisibility = (listener: () => void) => {
  document.addEventListener('visibilitychange', listener)
  return () => document.removeEventListener('visibilitychange', listener)
}

/** "Quant paper 3, 60 min" */
function paperLine(exams: ExamPaper[], { examId }: Challenge) {
  const paper = findPaper(exams, examId)
  if (!paper) return titleOf(paper)
  return `${titleOf(paper)}, ${(paper.kind === 'mcq' ? paper.exam : paper.round).minutes} min`
}

function headline({ kind, challenge: { opponent, sentByMe, startsInMins } }: Notice) {
  const them = opponent.name
  switch (kind) {
    case 'asked':
      return `${them} challenged you`
    case 'accepted':
      return sentByMe ? `${them} accepted your challenge` : `You accepted ${them}’s challenge`
    case 'start':
      return sentByMe && startsInMins === 0 ? `${them} accepted. You can start` : `Time to start your challenge with ${them}`
    case 'declined':
      return `${them} declined your challenge`
    case 'result':
      return `You and ${them} have both finished`
  }
}

const IN_SHORT: Record<NoticeKind, string> = {
  start: 'ready to start',
  asked: 'challenged you',
  accepted: 'accepted',
  result: 'both finished',
  declined: 'declined',
}

/** What follows the paper's name, in a sentence that stays true for a while. */
function terms({ kind, challenge: c }: Notice, now: number) {
  if (kind === 'asked') return `Starts ${startWhen(c, now)}.`
  if (kind === 'accepted') return `Starts ${opensWhen(c.startsAt!, now)}.`
  if (kind === 'start') return `Open until ${dayAndTime(c.closesAt, now)}.`
  return kind === 'result' ? `${statusLine(c, now)}.` : ''
}

function Countdown({ challenge }: { challenge: Challenge }) {
  const now = useNow()
  const left = Date.parse(challenge.startsAt!) - now
  if (left > HOUR_MS) return `Starts ${startWhen(challenge, now)}.`
  return <span className="tabular-nums">Starts in {clock(Math.max(0, Math.ceil(left / 1000)))}.</span>
}

/**
 * The popup about challenges, and the browser's own notification when no tab of the site is on screen. It waits
 * while any tab has something on a clock, and only one tab shows each notice.
 */
export default function ChallengeNotices({ say }: { say: (text: string) => void }) {
  const { challenges = [], notices, offset, answer } = useChallenges()
  const { rollNo } = useApp().profile
  const { pathname, search } = useLocation()
  const onClock = useOnClock()
  const isHidden = useSyncExternalStore(onVisibility, () => document.hidden)
  /** Keys of what this tab is showing. */
  const [open, setOpen] = useState<string[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const popup = useRef<HTMLElement>(null)

  const params = new URLSearchParams(search)
  const inChallenge = pathname === '/mock-exam' ? params.get('challenge') : null
  // The start page of a challenge, and its result, already say all this.
  const isOnPage = (n: Notice) => n.challenge.id === inChallenge
  const shown = notices.filter((n) => open.includes(n.key) && !isOnPage(n))
  // Several are only a link to the list.
  const isListed = shown.length > 1 && pathname === '/friends' && params.get('tab') === 'challenges'

  const isNeeded = shown.length > 0 || unseen(rollNo, 'shown', notices).length > 0
  const papers = useApi<ExamPaper[]>(isNeeded ? '/exams' : null)
  const exams = papers.data ?? []
  // Without the list the popup is still worth showing: only the name of the paper is missing.
  const isReady = papers.data !== undefined || papers.error !== null
  const lineOf = (n: Notice) => (papers.data ? `${paperLine(exams, n.challenge)}.` : '')

  useEffect(() => (isHidden ? undefined : raise(ON_SCREEN)), [isHidden])

  useEffect(() => {
    setOpen((keys) => (inChallenge ? keys.filter((key) => !key.startsWith(inChallenge)) : keys))
  }, [inChallenge])

  useEffect(() => {
    if (isListed) setOpen([])
  }, [isListed])

  // Runs again on every reply from the server, which is what brings back anything that had to wait.
  useEffect(() => {
    if (!isReady || onClock) return
    let isCurrent = true

    const tell = async () => {
      if (browserNotices(rollNo) !== 'on' || (await isRaised(ON_SCREEN)) || !isCurrent) return
      // They accepted it themselves, on another laptop.
      const news = notices.filter((n) => n.kind !== 'accepted' || n.challenge.sentByMe)
      const fresh = await navigator.locks.request('ipd.seen', () => takeUnseen(rollNo, 'told', news, challenges))
      if (!fresh.length) return
      const [first] = fresh
      const isOne = fresh.length === 1
      const notification = new Notification(isOne ? headline(first) : `${fresh.length} updates on your challenges`, {
        body: isOne ? lineOf(first) : fresh.map(headline).join('\n'),
        tag: first.key,
      })
      notification.onclick = () => {
        window.focus()
        notification.close()
      }
    }

    const show = async () => {
      if (!document.hasFocus()) await new Promise((resolve) => setTimeout(resolve, POLITE_MS))
      // Changing it under the mouse could turn Accept into something else.
      if (!isCurrent || popup.current?.matches(':hover, :focus-within')) return
      const fresh = (
        await navigator.locks.request('ipd.seen', () => takeUnseen(rollNo, 'shown', notices, challenges))
      ).filter((n) => !isOnPage(n))
      if (!fresh.length) return
      setError(null)
      setOpen((keys) => [...keys, ...fresh.map((n) => n.key)])
      const now = Date.now() + offset
      say(fresh.map((n) => `${headline(n)}. ${lineOf(n)} ${terms(n, now)}`).join(' '))
    }

    void (async () => {
      if ((await isRaised(ON_CLOCK)) || document.querySelector('dialog[open], [role="dialog"]') || !isCurrent) return
      await (isHidden ? tell() : show())
    })()
    return () => {
      isCurrent = false
    }
  }, [notices, isReady, onClock, isHidden, inChallenge])

  const isShowing = !onClock && !isListed && (shown.length > 0 || error !== null)

  useLayoutEffect(() => {
    const el = popup.current
    if (!el) return
    // It stays put as far as it can, but a new page or a new text starts from the usual corner.
    let corner = 0
    const place = () => {
      if (el.style.left && el.matches(':hover, :focus-within')) return
      const { index, left, top } = freeCorner(el, corner)
      corner = index
      el.style.left = `${left}px`
      el.style.top = `${top}px`
    }
    place()
    // The page below can load, grow or scroll the focus under it.
    const watch = new ResizeObserver(place)
    watch.observe(document.body)
    window.addEventListener('resize', place)
    document.addEventListener('focusin', place)
    return () => {
      watch.disconnect()
      window.removeEventListener('resize', place)
      document.removeEventListener('focusin', place)
    }
  }, [isShowing, pathname, shown.map((n) => n.key).join()])

  if (!isShowing) return null

  /** The popup is about to go, and would take the keyboard's place on the page with it. */
  const giveFocusBack = () => {
    if (popup.current?.contains(document.activeElement)) document.getElementById('content')?.focus({ preventScroll: true })
  }
  const close = () => {
    giveFocusBack()
    setOpen([])
    setError(null)
  }
  const reply = async ({ challenge }: Notice, verb: 'accept' | 'decline') => {
    setBusy(challenge.id)
    setError(null)
    giveFocusBack()
    await answer(challenge, verb).catch((e: Error) => setError(e.message))
    setBusy(null)
  }

  const [first] = shown
  const isOne = shown.length === 1
  return (
    <section
      ref={popup}
      aria-label="Challenges"
      // So that a click here doesn't take the cursor out of what they were typing.
      onMouseDown={(e) => e.preventDefault()}
      className="anim-fade fixed z-40 w-88 rounded-2xl border border-line bg-surface p-5 shadow-float"
    >
      <div className="flex items-start gap-3">
        <h2 className="line-clamp-3 min-w-0 flex-1 wrap-anywhere text-sm font-semibold">
          {isOne ? headline(first) : shown.length ? `${shown.length} updates on your challenges` : 'That didn’t work'}
        </h2>
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="-mr-2 -mt-1.5 grid size-8 shrink-0 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
        >
          <X className="size-4" />
        </button>
      </div>

      {isOne && <Details notice={first} line={lineOf(first)} />}
      {shown.length > 1 && (
        <ul className="mt-1 space-y-1 text-sm">
          {shown.slice(0, 3).map((n) => (
            <li key={n.key} className="flex gap-3">
              <span className="min-w-0 flex-1 truncate">{n.challenge.opponent.name}</span>
              <span className="text-muted">{IN_SHORT[n.kind]}</span>
            </li>
          ))}
          {shown.length > 3 && <li className="text-muted">and {shown.length - 3} more</li>}
        </ul>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}

      {shown.length > 0 && (
        <div className="mt-4 flex gap-2">
          {!isOne ? (
            <Link to="/friends?tab=challenges" onClick={close} className={buttonClass('primary', 'sm')}>See them all</Link>
          ) : first.kind === 'asked' ? (
            <>
              <Button size="sm" variant="primary" disabled={busy !== null} onClick={() => reply(first, 'accept')}>Accept</Button>
              <Button size="sm" disabled={busy !== null} onClick={() => reply(first, 'decline')}>Decline</Button>
            </>
          ) : first.kind === 'start' ? (
            <Link to={`/mock-exam?challenge=${first.challenge.id}`} className={buttonClass('primary', 'sm')}>Take the paper</Link>
          ) : first.kind === 'accepted' ? (
            <Link to={`/mock-exam?challenge=${first.challenge.id}`} className={buttonClass('secondary', 'sm')}>Go to the start page</Link>
          ) : first.kind === 'result' ? (
            <Link to={`/attempts/${first.challenge.id}`} onClick={close} className={buttonClass('secondary', 'sm')}>
              Review your answers
            </Link>
          ) : (
            <Link to="/friends" onClick={close} className={buttonClass('secondary', 'sm')}>Challenge someone else</Link>
          )}
        </div>
      )}
    </section>
  )
}

function Details({ notice, line }: { notice: Notice; line: string }) {
  const { offset } = useChallenges()
  const { kind, challenge: c } = notice
  return (
    <div className="mt-1 text-sm">
      <p className="wrap-anywhere">
        {line} {kind === 'accepted' ? <Countdown challenge={c} /> : terms(notice, Date.now() + offset)}
      </p>
      {kind === 'result' && (
        <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 tabular-nums">
          <dt>You</dt>
          <dd>{scoreLine(c.examId, c.mine!)}</dd>
          <dt className="max-w-28 truncate">{c.opponent.name}</dt>
          <dd>{scoreLine(c.examId, c.theirs!)}</dd>
        </dl>
      )}
    </div>
  )
}
