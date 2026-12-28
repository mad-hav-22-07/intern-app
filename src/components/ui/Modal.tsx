import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { isWide } from '@/hooks/useWide'
import { cn } from '@/lib/cn'
import { keepFocus } from '@/lib/keepFocus'
import { useWhyWaiting, WAITING } from '@/lib/waiting'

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
  const why = useWhyWaiting()
  // Read before the first commit, because an autoFocus field takes focus during it.
  const [opener] = useState(() => document.activeElement)

  // It grows out of the button that opened it. Before the first paint, and only read while it opens.
  useLayoutEffect(() => {
    const from = opener?.closest('body *')?.getBoundingClientRect()
    if (!from?.width) return
    const { offsetLeft, offsetTop, style } = panel.current!
    style.transformOrigin = `${from.left + from.width / 2 - offsetLeft}px ${from.top + from.height / 2 - offsetTop}px`
  }, [opener])

  useEffect(() => {
    const el = panel.current
    if (el && !el.contains(document.activeElement)) {
      // On a phone a field would open the keyboard over half of what they have just opened.
      const field = isWide() && el.querySelector<HTMLElement>('input:not(:disabled), textarea, select')
      ;(field || el).focus()
    }
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
      if (opener instanceof HTMLElement) opener.focus()
      // It opened by itself, or what opened it has gone.
      if (document.activeElement === document.body) keepFocus()
    }
  }, [opener])

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      // With two open, only the one on top.
      const top = [...document.querySelectorAll('[aria-modal]')].at(-1)
      if (e.key !== 'Escape' || e.defaultPrevented || top !== panel.current) return
      e.preventDefault()
      onClose()
    }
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
    // Its height on a phone is what the keyboard leaves, which an iPhone's window doesn't tell.
    <div className="fixed inset-0 z-50 grid place-items-center p-4 max-lg:[container-type:size] max-lg:px-(--edge) max-lg:pb-[calc(1rem+var(--safe-bottom)+var(--keyboard))] max-lg:pt-[calc(1rem+env(safe-area-inset-top))]">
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
          'anim-open relative flex max-h-[90dvh] w-full flex-col rounded-2xl border border-line bg-surface shadow-float outline-none',
          'max-lg:max-h-[calc(100dvh-2rem-env(safe-area-inset-top)-var(--safe-bottom)-var(--keyboard))]',
          // Not enough height to keep the title and the buttons in view.
          '[@container(height<30rem)]:block [@container(height<30rem)]:overflow-y-auto',
          wide ? 'max-w-2xl' : 'max-w-md',
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 px-6 pt-6 max-sm:px-5 max-sm:pt-5">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold">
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
        {children && <div className="scroll-thin min-h-0 flex-1 overflow-y-auto p-6 max-lg:overscroll-contain max-sm:p-5 [@container(height<30rem)]:overflow-visible">{children}</div>}
        <div role="status" className="shrink-0">
          {why && (
            <p className={cn('anim-fade mx-6 pb-6 pt-4 text-xs leading-relaxed text-muted max-sm:mx-5 max-sm:pb-5', !!children && 'border-t border-line-soft')}>
              <span className="font-medium text-ink">{WAITING[why].title}.</span> {WAITING[why].text}
            </p>
          )}
        </div>
        {footer && (
          <div className={cn('flex shrink-0 flex-wrap justify-end gap-2 px-6 pb-6 max-sm:px-5 max-sm:pb-5', !children && !why && 'pt-6')}>
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
