import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '@/lib/cn'

type Props = {
  onClose: () => void
  title: ReactNode
  sub?: ReactNode
  children?: ReactNode
  footer?: ReactNode
  wide?: boolean
}

const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]'

export function Modal({ open, ...props }: Props & { open: boolean }) {
  return open ? <Dialog {...props} /> : null
}

function Dialog({ onClose, title, sub, children, footer, wide }: Props) {
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  // Read before the first commit, because an autoFocus field takes focus during it.
  const [opener] = useState(() => document.activeElement)

  useEffect(() => {
    const el = panel.current
    if (el && !el.contains(document.activeElement)) {
      const field = el.querySelector<HTMLElement>('input:not(:disabled), textarea, select')
      ;(field ?? el).focus()
    }
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
      if (opener instanceof HTMLElement) opener.focus()
    }
  }, [opener])

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  function keepFocusInside(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'Tab') return
    const stops = [...e.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((s) => s.tabIndex >= 0)
    const first = stops[0]
    const last = stops[stops.length - 1]
    const active = document.activeElement
    if (e.shiftKey && (active === first || active === e.currentTarget)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && active === last) {
      e.preventDefault()
      first.focus()
    }
  }

  // In <body>, so no ancestor's overflow or transform can clip it.
  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      {/* The second click of a double click on whatever opened this lands here, and shouldn't close it. */}
      <div className="anim-fade absolute inset-0 bg-scrim" onClick={(e) => e.detail < 2 && onClose()} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={keepFocusInside}
        className={cn(
          'anim-in relative flex max-h-[90dvh] w-full flex-col rounded-2xl border border-line bg-surface shadow-float outline-none',
          wide ? 'max-w-2xl' : 'max-w-md',
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 px-5 pt-5">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-semibold">
              {title}
            </h2>
            {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="-mr-1.5 -mt-1.5 grid size-8 shrink-0 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>
        {children && <div className="scroll-thin min-h-0 flex-1 overflow-y-auto p-5">{children}</div>}
        {footer && (
          <div className={cn('flex shrink-0 flex-wrap justify-end gap-2 px-5 pb-5', !children && 'pt-5')}>
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
