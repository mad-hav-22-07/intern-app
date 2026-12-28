import { Fragment, useEffect, useRef, type ReactNode } from 'react'
import { Outlet } from 'react-router-dom'
import { ThemeChoice } from '@/components/ui/ThemeChoice'
import { ROLES } from '@/data/roles'
import { isWide } from '@/hooks/useWide'

/** How many seconds each role is lit. */
const LIT_FOR = 2.2

/** They light up one after another. Each keeps to one line, and has its comma with it. */
const roleNames = ROLES.map(({ id, label }, i) => (
  <Fragment key={id}>
    {i === ROLES.length - 1 && 'and '}
    <span className="whitespace-nowrap">
      <span
        className="lit-in-turn font-medium"
        style={{ animationDuration: `${ROLES.length * LIT_FOR}s`, animationDelay: `${i * LIT_FOR}s` }}
      >
        {label}
      </span>
      {i < ROLES.length - 2 && ','}
    </span>{' '}
  </Fragment>
))

/** The title of every step is at the same height. So is its first field, except on the narrowest phones. */
export function AuthPage() {
  return (
    <div className="flex min-h-dvh flex-col lg:grid lg:grid-cols-[5fr_4fr]">
      <header className="bg-nav px-(--edge) pb-4 pt-[calc(1rem+env(safe-area-inset-top))] low:pb-2.5 low:pt-[calc(0.625rem+env(safe-area-inset-top))] text-nav-muted lg:sticky lg:top-0 lg:order-last lg:h-dvh lg:p-12">
        <div className="max-lg:mx-auto max-lg:max-w-[25rem] lg:flex lg:h-full lg:flex-col lg:justify-between">
          <p className="flex items-baseline gap-2 text-2xs">
            <span className="text-base font-bold text-nav-ink">Internship Prep</span>
            IIT Madras
          </p>
          <p className="mt-1 text-balance text-sm leading-snug low:hidden lg:max-w-[25rem] lg:text-pretty lg:text-2xl lg:leading-[1.35]">
            Practice, mock exams and past interview notes for {roleNames}
            internships
          </p>
        </div>
      </header>

      <main className="flex grow flex-col gap-8 px-(--edge) pb-[calc(1.5rem+max(var(--safe-bottom),var(--keyboard)))] pt-6 sm:pt-16 low:pt-4 lg:px-12 lg:pb-12 lg:pt-[23dvh]">
        <div className="mx-auto w-full max-w-[25rem]">
          <Outlet />
        </div>
        {/* The space above it is the gap, not its padding, which would cover part of the button before it. */}
        <div className="mx-auto mt-auto w-full max-w-[25rem] shorter:-mb-6">
          <ThemeChoice className="w-52" />
        </div>
      </main>
    </div>
  )
}

export function AuthHeading({ title, children }: { title: string; children: ReactNode }) {
  const heading = useRef<HTMLDivElement>(null)
  // With a phone on its side, the button of the step before was so far down that this would be above the screen.
  useEffect(() => {
    if (!isWide()) heading.current!.scrollIntoView({ block: 'nearest' })
    // The step before took the focus with it. On a laptop the first field has it by now.
    if (document.activeElement === document.body) heading.current!.focus({ preventScroll: true })
  }, [])

  return (
    <div ref={heading} tabIndex={-1} className="pb-1 outline-none">
      <h1 className="text-2xl font-semibold max-sm:text-xl">{title}</h1>
      <p className="mt-1 min-h-[2lh] text-pretty text-sm text-muted">{children}</p>
    </div>
  )
}
