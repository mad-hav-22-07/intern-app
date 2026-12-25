import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Button, buttonClass } from '@/components/ui/Button'
import { useApp } from '@/context/AppContext'
import { useRole } from '@/context/useRole'
import { useHasClaude } from '@/hooks/useHasClaude'
import { ALL_TARGETS, stepsFor, type Step } from './steps'
import { hasSeenTour, onStartTour, rememberTour } from './tour'

type Box = { left: number; top: number; right: number; bottom: number }

/** From the outline to the text beside it. In pixels, like everything measured here. */
const GAP = 16
const CORNER = 10

function boxAround(el: Element): Box {
  const { left, top, right, bottom } = el.getBoundingClientRect()
  // A link or button has room around its words already.
  const pad = el.matches('a, button') ? 2 : 8
  return { left: left - pad, top: top - pad, right: right + pad, bottom: bottom + pad }
}

/** Two links right below each other get one outline. */
function joined(boxes: Box[]): Box[] {
  return boxes.reduce<Box[]>((all, box) => {
    const last = all.at(-1)
    if (!last || last.left !== box.left || box.top > last.bottom) return [...all, box]
    return [...all.slice(0, -1), { ...last, bottom: box.bottom }]
  }, [])
}

function outline({ left, top, right, bottom }: Box) {
  const arc = (x: number, y: number) => `a${CORNER} ${CORNER} 0 0 1 ${x * CORNER} ${y * CORNER}`
  return `M${left + CORNER} ${top}H${right - CORNER}${arc(1, 1)}V${bottom - CORNER}${arc(-1, 1)}H${left + CORNER}${arc(-1, -1)}V${top + CORNER}${arc(1, -1)}Z`
}

/** Opens by itself on a student's first visit to Home with a role, and from `startTour()` on any page. */
export function Tour() {
  const { profile, dailyGoal } = useApp()
  const { role } = useRole()
  const isHome = useLocation().pathname === '/'
  /** What the steps point at, as far as the page has it. Null while the tour is closed. */
  const [targets, setTargets] = useState<string[] | null>(null)
  const steps = stepsFor(role?.label ?? 'your role', dailyGoal, useHasClaude(targets !== null))

  useEffect(() => {
    const start = () => {
      // Without a role it leaves the role out, so it still opens once they have one.
      if (role) rememberTour(profile.rollNo)
      setTargets(ALL_TARGETS.filter((target) => document.querySelector(target)))
    }
    // Something else may be asking the student a question. Then it waits for their next visit to Home.
    if (isHome && role && !hasSeenTour(profile.rollNo) && !document.querySelector('[role="dialog"]')) start()
    return onStartTour(start)
  }, [isHome, role, profile.rollNo])

  return targets && <Steps steps={steps.filter((step) => targets.includes(step.target))} onClose={() => setTargets(null)} />
}

function Steps({ steps, onClose }: { steps: Step[]; onClose: () => void }) {
  const id = useId()
  const [at, setAt] = useState(0)
  const [boxes, setBoxes] = useState<Box[]>([])
  const [top, setTop] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const next = useRef<HTMLButtonElement>(null)
  const { target, title, text } = steps[at]
  const isLast = at === steps.length - 1

  // The browser keeps focus inside an open <dialog>, and gives it back on close.
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    // The browser picks the first button, and Enter there would skip the tour.
    next.current!.focus()
    document.body.style.overflow = 'hidden'
    return () => {
      el.close()
      document.body.style.overflow = ''
    }
  }, [])

  useLayoutEffect(() => {
    const place = () => {
      const targets = [...document.querySelectorAll(target)]
      // In a short window part of the sidebar is scrolled away. The first target goes last, so it wins.
      for (const el of [...targets].reverse()) el.scrollIntoView({ block: 'nearest' })
      const found = joined(targets.map(boxAround))
      const lowest = window.innerHeight - card.current!.offsetHeight - GAP
      setBoxes(found)
      setTop(Math.max(GAP, Math.min(found[0].top, lowest)))
    }
    place()
    // Back and Skip come and go, and may have held the focus.
    if (!card.current!.contains(document.activeElement)) next.current!.focus()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [target])

  const go = (by: number) => setAt((now) => Math.max(0, Math.min(now + by, steps.length - 1)))

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'ArrowRight') go(1)
    if (e.key === 'ArrowLeft') go(-1)
  }

  const [first] = boxes
  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      onKeyDown={onKeyDown}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      // Clicking beside the box would take the focus out of it, and the arrow keys with it.
      onMouseDown={(e) => !card.current!.contains(e.target as Node) && e.preventDefault()}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden border-0 bg-transparent p-0 text-ink backdrop:bg-transparent"
    >
      <svg aria-hidden className="absolute inset-0 size-full">
        <path d={`M0 0H9999V9999H0Z${boxes.map(outline).join('')}`} fillRule="evenodd" className="fill-scrim" />
        {boxes.map((box) => (
          <path key={box.top} d={outline(box)} strokeWidth={2} className="fill-none stroke-accent" />
        ))}
      </svg>

      <div
        ref={card}
        className="absolute w-88 rounded-xl bg-surface p-5 shadow-float"
        style={first && { left: first.right + GAP, top }}
      >
        {first && (
          <span
            aria-hidden
            className="absolute -left-1.5 size-3 rotate-45 bg-surface"
            style={{ top: (first.top + first.bottom) / 2 - top - 6 }}
          />
        )}
        <div aria-live="polite">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id={`${id}-title`} className="text-base font-semibold text-balance">
              {title}
            </h2>
            <p className="shrink-0 text-xs tabular-nums text-muted">
              {at + 1} of {steps.length}
            </p>
          </div>
          <p id={`${id}-text`} className="mt-1.5 text-sm">
            {text}
          </p>
        </div>
        <div className="mt-5 flex items-center gap-2">
          {isLast ? (
            <Link to="/guide" className="link mr-auto text-xs">
              Open the site guide
            </Link>
          ) : (
            <Button size="sm" variant="ghost" className="-ml-3 mr-auto" onClick={onClose}>
              Skip
            </Button>
          )}
          {at > 0 && (
            <Button size="sm" onClick={() => go(-1)}>
              Back
            </Button>
          )}
          <button
            ref={next}
            type="button"
            className={buttonClass('primary', 'sm', 'w-16')}
            onClick={isLast ? onClose : () => go(1)}
          >
            {isLast ? 'Done' : 'Next'}
          </button>
        </div>
      </div>
    </dialog>
  )
}
