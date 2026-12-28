import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button, buttonClass } from '@/components/ui/Button'
import { useApp } from '@/context/AppContext'
import { useRole } from '@/context/useRole'
import { useHasClaude } from '@/hooks/useHasClaude'
import { isWide } from '@/hooks/useWide'
import { cn } from '@/lib/cn'
import { keepFocus } from '@/lib/keepFocus'
import { stepsFor, type Step } from './steps'

type Box = { left: number; top: number; right: number; bottom: number }

/** From the outline to the text beside it. In pixels, like everything measured here. */
const GAP = 16
const CORNER = 10
/** With less room than this beside what it points at, the text goes below or above it. */
const NARROWEST = 280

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

type Place = { left: number; top: number; side: 'right' | 'below' | 'above'; arrow: number }

/** Beside what it points at. On an upright phone there is no room there, so below or above all of it. */
function placeFor(card: HTMLElement, boxes: Box[]): Place {
  const [first] = boxes
  const left = first.right + GAP
  const room = window.innerWidth - GAP - left
  const isBeside = room >= NARROWEST
  card.style.maxWidth = `${isBeside ? room : window.innerWidth - 2 * GAP}px`

  const height = card.offsetHeight
  const lowest = window.innerHeight - height - GAP
  if (isBeside) {
    const top = Math.max(GAP, Math.min(first.top, lowest))
    return { left, top, side: 'right', arrow: (first.top + first.bottom) / 2 - top }
  }
  const below = Math.max(...boxes.map((b) => b.bottom)) + GAP
  const above = Math.min(...boxes.map((b) => b.top)) - GAP - height
  const side = below <= lowest ? 'below' : 'above'
  const nearest = boxes.reduce((a, b) => (side === 'below' ? b.bottom > a.bottom : b.top < a.top) ? b : a)
  const start = Math.max(GAP, Math.min(nearest.left, window.innerWidth - GAP - card.offsetWidth))
  return {
    left: start,
    top: side === 'below' ? below : Math.max(GAP, above),
    side,
    arrow: Math.min((nearest.left + nearest.right) / 2 - start, card.offsetWidth - 2 * GAP),
  }
}

const ARROW = { right: ['-left-1.5', 'top'], below: ['-top-1.5', 'left'], above: ['-bottom-1.5', 'left'] } as const

/** Loaded only when a tour starts. */
export default function TourSteps({ onClose }: { onClose: () => void }) {
  const { dailyGoal } = useApp()
  const { role } = useRole()
  const hasClaude = useHasClaude()
  const [wide] = useState(isWide)
  const steps = stepsFor(role?.label ?? 'your role', dailyGoal, wide, hasClaude)
  /** What the steps point at, as far as the page has it. */
  const [targets, setTargets] = useState<string[]>()

  // On a phone the menu they point at opens together with the tour, so it isn't on the page any earlier.
  useLayoutEffect(() => {
    setTargets(steps.map(({ target }) => target).filter((target) => document.querySelector(target)))
  }, [])

  return targets && <Steps steps={steps.filter((step) => targets.includes(step.target))} onClose={onClose} />
}

function Steps({ steps, onClose }: { steps: Step[]; onClose: () => void }) {
  const id = useId()
  const [step, setStep] = useState(0)
  const [boxes, setBoxes] = useState<Box[]>([])
  const [at, setAt] = useState<Place>()
  const dialog = useRef<HTMLDialogElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const next = useRef<HTMLButtonElement>(null)
  const { target, title, text } = steps[step]
  const isLast = step === steps.length - 1

  // The browser keeps focus inside an open <dialog>, and gives it back on close.
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    // The browser picks the first button, and Enter there would skip the tour.
    next.current!.focus()
    document.body.style.overflow = 'hidden'
    return () => {
      el.close()
      // On a first visit the button that led here has gone.
      if (document.activeElement === document.body) keepFocus()
      document.body.style.overflow = ''
    }
  }, [])

  useLayoutEffect(() => {
    const place = () => {
      const targets = [...document.querySelectorAll(target)]
      // In a short window part of the sidebar is scrolled away. The first target goes last, so it wins.
      for (const el of [...targets].reverse()) el.scrollIntoView({ block: 'nearest' })
      const found = joined(targets.map(boxAround))
      setBoxes(found)
      setAt(placeFor(card.current!, found))
    }
    place()
    // Back and Skip come and go, and may have held the focus.
    if (!card.current!.contains(document.activeElement)) next.current!.focus()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [target])

  const go = (by: number) => setStep((now) => Math.max(0, Math.min(now + by, steps.length - 1)))

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'ArrowRight') go(1)
    if (e.key === 'ArrowLeft') go(-1)
  }

  const [edge, along] = ARROW[at?.side ?? 'right']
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
          <path key={`${box.left} ${box.top}`} d={outline(box)} strokeWidth={2} className="fill-none stroke-accent" />
        ))}
      </svg>

      <div
        ref={card}
        className="absolute w-88 rounded-xl bg-surface p-5 shadow-float"
        style={at && { left: at.left, top: at.top }}
      >
        {at && (
          <span
            aria-hidden
            className={cn('absolute size-3 rotate-45 bg-surface', edge)}
            style={{ [along]: at.arrow - 6 }}
          />
        )}
        <div aria-live="polite">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id={`${id}-title`} className="text-base font-semibold text-balance">
              {title}
            </h2>
            <p className="shrink-0 text-xs tabular-nums text-muted">
              {step + 1} of {steps.length}
            </p>
          </div>
          <p id={`${id}-text`} className="mt-1.5 text-sm">
            {text}
          </p>
        </div>
        <div className="mt-5 flex items-center gap-2">
          {isLast ? (
            <Link to="/guide" className="link tap mr-auto text-xs">
              Open the site guide
            </Link>
          ) : (
            <Button size="sm" variant="ghost" className="-ml-3 mr-auto" onClick={onClose}>
              Skip
            </Button>
          )}
          {step > 0 && (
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
