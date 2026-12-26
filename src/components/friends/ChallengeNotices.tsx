import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation } from 'react-router-dom'
import { X } from 'lucide-react'
import type { ExamPaper } from '@shared/contracts/exams'
import type { Challenge } from '@shared/contracts/friends'
import { openPaper } from '@/components/exam/unsent'
import { Button, buttonClass } from '@/components/ui/Button'
import { useApp } from '@/context/AppContext'
import { useChallenges, useNow } from '@/context/ChallengesContext'
import { browserNotices, notify } from '@/lib/browserNotices'
import { ON_CLOCK, useOnClock } from '@/lib/onClock'
import { isRaised, raise } from '@/lib/tabs'
import { hasUnsaved } from '@/lib/unsaved'
import { startLine, statusLine, timeLeft } from './challengeState'
import { freeCorner } from './freeCorner'
import { takeUnseen, unseen, type Notice } from './notices'
import { findPaper, minutesOf, scoreLine, titleOf } from './papers'
import { useApi } from './useApi'

/** Raised by every tab of the site that is on screen. */
const ON_SCREEN = 'ipd.screen'
/** How long a tab on screen leaves it to the one the student is in. */
const POLITE_MS = 1000
/** A box, the tour or a phone's menu over the page. */
const BOX = 'dialog[open], [role="dialog"], #menu'
/** In use. On a phone the last thing pressed counts as hovered until something else is. */
const IN_USE = window.matchMedia('(hover: hover)').matches ? ':hover, :focus-within' : ':focus-within'

const onVisibility = (listener: () => void) => {
  document.addEventListener('visibilitychange', listener)
  return () => document.removeEventListener('visibilitychange', listener)
}

/** "Quant paper 3, 60 min" */
function paperLine(exams: ExamPaper[], { examId }: Challenge) {
  const paper = findPaper(exams, examId)
  return paper ? `${titleOf(paper)}, ${minutesOf(paper)} min` : titleOf(paper)
}

function headline({ kind, challenge: { opponent, sentByMe, startsInMins } }: Notice) {
  const them = opponent.name
  switch (kind) {
    case 'asked':
      return `${them} challenged you`
    case 'accepted':
      return sentByMe ? `${them} accepted your challenge` : `You accepted ${them}’s challenge`
    case 'start':
      if (startsInMins !== 0) return `Time to start your challenge with ${them}`
      return sentByMe ? `${them} accepted. You can start` : `You accepted ${them}’s challenge. You can start`
    case 'declined':
      return `${them} declined your challenge`
    case 'result':
      return `You and ${them} have both finished`
  }
}

/** What follows the paper's name. */
function terms({ kind, challenge: c }: Notice, now: number) {
  if (kind === 'asked' || kind === 'accepted') return `${startLine(c, now)}.`
  if (kind === 'start') return `You have ${timeLeft(c.closesAt, now)} to take it.`
  return kind === 'result' ? `${statusLine(c, now)}.` : ''
}

/**
 * The popup about challenges, and the browser's own notification when no tab of the site is on screen. It waits
 * while any tab has something on a clock, and only one tab shows each notice.
 */
export default function ChallengeNotices({ say }: { say: (text: string) => void }) {
  const { challenges = [], notices, offset, answer, popupSlot } = useChallenges()
  const { rollNo } = useApp().profile
  const { pathname, search } = useLocation()
  const onClock = useOnClock()
  const isHidden = useSyncExternalStore(onVisibility, () => document.hidden)
  /** Keys of what this tab is showing. */
  const [open, setOpen] = useState<string[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const popup = useRef<HTMLElement>(null)
  const hasAnswered = useRef(false)

  const params = new URLSearchParams(search)
  const inChallenge = pathname === '/mock-exam' ? params.get('challenge') : null
  // The start page of a challenge, and its result, already say all this. A paper under way needs no start.
  const isKnown = (n: Notice) => n.challenge.id === inChallenge || openPaper(rollNo, n.challenge.id) !== null
  const shown = notices.filter((n) => open.includes(n.key) && !isKnown(n))
  // The list has the same buttons for each of several.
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
    let untilClosed: MutationObserver | undefined

    const tell = async () => {
      if (browserNotices(rollNo) !== 'on' || (await isRaised(ON_SCREEN)) || !isCurrent) return
      // They accepted it themselves, on another laptop.
      const news = notices.filter((n) => n.kind !== 'accepted' || n.challenge.sentByMe)
      const fresh = await navigator.locks.request('ipd.seen', () => takeUnseen(rollNo, 'told', news, challenges))
      if (!fresh.length) return
      const [first] = fresh
      const isOne = fresh.length === 1
      notify(isOne ? headline(first) : `${fresh.length} updates on your challenges`, {
        body: isOne ? lineOf(first) : fresh.map(headline).join('\n'),
        tag: first.key,
      })
    }

    const show = async () => {
      if (!document.hasFocus()) await new Promise((resolve) => setTimeout(resolve, POLITE_MS))
      if (!isCurrent) return
      // Changing it under the mouse could turn Accept into something else, unless that is what they just pressed.
      if (popup.current?.matches(IN_USE) && !hasAnswered.current) return
      hasAnswered.current = false
      const fresh = (
        await navigator.locks.request('ipd.seen', () => takeUnseen(rollNo, 'shown', notices, challenges))
      ).filter((n) => !isKnown(n))
      if (!fresh.length) return
      // The same friend may send the same challenge again, and a screen reader reads only what has changed.
      say('')
      await new Promise((resolve) => setTimeout(resolve, 50))
      setError(null)
      setOpen((keys) => [...keys, ...fresh.map((n) => n.key)])
      const now = Date.now() + offset
      say(fresh.map((n) => `${headline(n)}. ${lineOf(n)} ${terms(n, now)}`).join(' '))
    }

    const start = async () => {
      if ((await isRaised(ON_CLOCK)) || !isCurrent) return
      if (isHidden) return tell()
      if (!unseen(rollNo, 'shown', notices).length) return
      if (!document.querySelector(BOX)) return show()
      untilClosed = new MutationObserver(() => {
        if (document.querySelector(BOX)) return
        untilClosed!.disconnect()
        void start()
      })
      untilClosed.observe(document.body, { childList: true, subtree: true, attributeFilter: ['open'] })
    }
    void start()
    return () => {
      isCurrent = false
      untilClosed?.disconnect()
    }
  }, [notices, isReady, onClock, isHidden, inChallenge])

  const isShowing = !onClock && !isListed && (shown.length > 0 || error !== null)

  useLayoutEffect(() => {
    const el = popup.current
    if (!el) return
    // It stays put as far as it can, but a new page or a new text starts from the usual corner.
    let corner = 0
    const place = () => {
      if (el.style.left && el.matches(IN_USE)) return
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
    // An iPhone's keyboard changes only this.
    window.visualViewport?.addEventListener('resize', place)
    document.addEventListener('focusin', place)
    return () => {
      watch.disconnect()
      window.removeEventListener('resize', place)
      window.visualViewport?.removeEventListener('resize', place)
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
    hasAnswered.current = verb === 'accept'
    await answer(challenge, verb).catch((e: Error) => {
      hasAnswered.current = false
      setError(e.message)
    })
    setBusy(null)
  }

  const [first, ...others] = shown
  const box = (
    <section
      ref={popup}
      aria-label="Challenges"
      // So that a click here doesn't take the cursor out of what they were typing.
      onMouseDown={(e) => e.preventDefault()}
      onKeyDown={(e) => e.key === 'Escape' && close()}
      // The menu of a phone needs all of the screen.
      className="anim-fade fixed z-40 w-88 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-line bg-surface p-5 shadow-float max-lg:max-h-[calc(100dvh-var(--bar)-1.5rem-max(var(--safe-bottom),var(--keyboard)))] max-lg:overflow-y-auto [body:has(#menu)_&]:invisible"
    >
      <div className="flex items-start gap-3">
        <h2 className="line-clamp-3 min-w-0 flex-1 wrap-anywhere text-sm font-semibold">
          {first ? headline(first) : 'That didn’t work'}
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

      {first && <Details notice={first} line={lineOf(first)} />}
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}

      {first && (
        <div className="mt-4 flex gap-2">
          {first.kind === 'asked' ? (
            <>
              {/* Once answered the next one takes its place, and shouldn't get the second click of a double click. */}
              <Button size="sm" variant="primary" disabled={busy !== null} onClick={(e) => e.detail < 2 && reply(first, 'accept')}>
                Accept
              </Button>
              <Button size="sm" disabled={busy !== null} onClick={(e) => e.detail < 2 && reply(first, 'decline')}>Decline</Button>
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
      {others.length > 0 && (
        <p className="mt-4 truncate border-t border-line pt-3 text-xs">
          <Link to="/friends?tab=challenges" onClick={close} className="link">
            {others.length === 1 ? headline(others[0]) : `${others.length} more updates on your challenges`}
          </Link>
        </p>
      )}
    </section>
  )
  return popupSlot ? createPortal(box, popupSlot) : box
}

function Details({ notice, line }: { notice: Notice; line: string }) {
  const now = useNow()
  const { kind, challenge: c } = notice
  return (
    <div className="mt-1 text-sm">
      <p className="wrap-anywhere tabular-nums">{line} {terms(notice, now)}</p>
      {kind !== 'asked' && hasUnsaved() && (
        <p className="mt-2 text-muted">What you wrote on this page isn’t saved. Copy or save it before you leave.</p>
      )}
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
