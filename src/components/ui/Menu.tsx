import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

/** A button that opens a short list of links and buttons. Choosing one closes it. */
export function Menu({
  label,
  trigger,
  triggerClass,
  panelClass,
  className,
  children,
}: {
  label: string
  trigger: ReactNode
  triggerClass: string
  /** Where the list sits, how wide it is, and its corner or side beside the button, such as `origin-top`. */
  panelClass: string
  className?: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      button.current?.focus()
      setOpen(false)
    }
    // An iPhone sends no mouse events for a press on plain text.
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  return (
    <div
      ref={box}
      className={cn('relative', className)}
      onBlur={(e) => e.relatedTarget && !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
    >
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={triggerClass}
      >
        {trigger}
      </button>
      {open && (
        <div
          className={cn(
            'anim-open absolute z-40 rounded-xl border border-line bg-surface p-1.5 text-ink shadow-float',
            panelClass,
          )}
          // The chosen item is about to go, and a dialog it opens hands focus back to this button.
          onClick={() => {
            button.current?.focus()
            setOpen(false)
          }}
        >
          {children}
        </div>
      )}
    </div>
  )
}

export const menuItem =
  'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm max-lg:min-h-11 outline-offset-[-2px] transition-colors duration-150 hover:bg-surface-2'
