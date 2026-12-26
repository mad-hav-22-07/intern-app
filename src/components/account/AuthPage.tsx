import { useEffect, useRef, type ReactNode } from 'react'
import { Outlet } from 'react-router-dom'
import { isWide } from '@/hooks/useWide'

/**
 * Bark from edge to edge, like the bar on a phone. The name, the form and the last line share one left edge, and the form
 * starts at the same height at every step.
 */
export function AuthPage() {
  return (
    <div
      id="signed-out"
      // Fields stay white without a line around them, and what has focus is marked in marigold, which shows on bark.
      className="grid min-h-dvh grid-cols-[minmax(0,28rem)] grid-rows-[auto_1fr_auto] justify-center gap-y-10 bg-nav px-(--edge) pb-[calc(1.5rem+var(--safe-bottom))] pt-[calc(1.25rem+env(safe-area-inset-top))] text-nav-ink [--line:transparent] [--mark:var(--nav-accent)] sm:grid-rows-[max(1.5rem,calc((100dvh-24rem)*0.42-4.5rem))_1fr_auto] lg:py-8 low:gap-y-2 low:pt-2 [&_input:focus]:outline-mark"
    >
      <p className="flex items-baseline gap-2 text-2xs text-nav-muted">
        <span className="text-base font-bold text-nav-ink">Internship Prep</span>
        IIT Madras
      </p>
      <main>
        <Outlet />
      </main>
      <p className="text-xs text-balance text-nav-muted low:mt-6">
        Practice, mock exams and past interview notes for internship season
      </p>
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
      <p className="mt-1.5 min-h-11 max-w-[22rem] text-sm text-pretty text-nav-muted low:min-h-0 low:max-w-none">{children}</p>
    </div>
  )
}
