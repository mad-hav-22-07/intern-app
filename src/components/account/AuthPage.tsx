import { useEffect, useRef, type ReactNode } from 'react'
import { isWide } from '@/hooks/useWide'

/**
 * Bark from edge to edge, like the bar on a phone. The name, the form and the last line share one left edge, and the form
 * starts at the same height at every step.
 */
export function AuthPage({ children }: { children: ReactNode }) {
  return (
    <div
      id="signed-out"
      // Fields stay white without a line around them, and what has focus is marked in marigold, which shows on bark.
      className="grid min-h-dvh grid-cols-[minmax(0,28rem)] grid-rows-[auto_1fr_auto] justify-center gap-y-10 bg-nav px-(--edge) pb-[calc(1.5rem+var(--safe-bottom))] pt-[calc(1.25rem+env(safe-area-inset-top))] text-nav-ink [--line:transparent] [--mark:var(--nav-accent)] sm:grid-rows-[max(1.5rem,calc((100dvh-24rem)*0.42-4.5rem))_1fr_auto] lg:py-8 low:gap-y-3 low:pt-3 [&_input:focus]:outline-mark"
    >
      <p className="text-base font-bold">Internship Prep</p>
      <main>{children}</main>
      <p className="text-2xs text-balance text-nav-muted">Practice, mock exams and past interview notes for IIT Madras</p>
    </div>
  )
}

export function AuthHeading({ title, children }: { title: string; children: ReactNode }) {
  const heading = useRef<HTMLDivElement>(null)
  // With a phone on its side, the button of the step before was so far down that this would be above the screen.
  useEffect(() => {
    if (!isWide()) heading.current!.scrollIntoView({ block: 'nearest' })
  }, [])

  return (
    <div ref={heading} className="pb-1">
      <h1 className="text-2xl font-semibold max-sm:text-xl">{title}</h1>
      <p className="mt-1.5 min-h-11 text-sm text-pretty text-nav-muted max-sm:min-h-16.5 low:min-h-0">{children}</p>
    </div>
  )
}
