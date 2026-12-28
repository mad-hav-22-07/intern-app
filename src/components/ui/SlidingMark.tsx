import { useLayoutEffect, useRef } from 'react'
import { cn } from '@/lib/cn'

/** `index.css` asks the same before a button may move. */
const AT_WORK = '[role="timer"], .code-input'

/**
 * For the box around a few things to choose from: slides the mark of the chosen one over from the one before. Everything
 * else about the choice has already happened. Goes with `SlidingMark`, and the box needs `isolate`.
 */
export function useSlidingMark(chosen: string) {
  const box = useRef<HTMLDivElement>(null)
  const last = useRef<Element>(null)

  useLayoutEffect(() => {
    const before = last.current
    const now = box.current!.querySelector('[data-mark="on"]')
    last.current = now
    if (!before || !now || before === now || document.querySelector(AT_WORK)) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // The one before is where it is seen now, which may be halfway.
    const from = before.getBoundingClientRect()
    if (!from.width) return
    for (const slide of now.getAnimations()) slide.cancel()
    const to = now.getBoundingClientRect()
    now.animate(
      { transform: [`translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`, 'none'] },
      { duration: 200, easing: 'cubic-bezier(0.25, 0.5, 0.25, 1)' },
    )
  }, [chosen])

  return box
}

/** Behind each thing to choose, which is `relative`. Only the one that is `on` shows. Not in high contrast, which drops backgrounds. */
export function SlidingMark({ on, className }: { on: boolean; className: string }) {
  return (
    <span
      aria-hidden
      data-mark={on ? 'on' : 'off'}
      className={cn('absolute inset-0 -z-10 origin-top-left forced-colors:hidden', !on && 'invisible', className)}
    />
  )
}
