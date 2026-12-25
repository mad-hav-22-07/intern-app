import { useEffect, useRef, type ReactNode } from 'react'
import { ROLES } from '@/data/roles'
import { isWide } from '@/hooks/useWide'
import { cn } from '@/lib/cn'

const INSIDE = [
  ['Study material', 'What to study for each role, in the order to study it.'],
  ['Practice', 'Coding, SQL and case problems you solve on the site.'],
  ['Mock exams', 'Timed papers. When you finish, each question is explained.'],
  ['Blue Book', 'How each company picks its interns: eligibility, rounds, and notes from students who went through them.'],
  ['Assistant', 'Answers questions about companies and topics from all of this.'],
  ['Friends', 'Challenge a batchmate to the same paper and compare scores.'],
]

const ROW = 'grid grid-cols-[8.5rem_1fr] gap-4 max-sm:grid-cols-[7rem_1fr] py-3.5 first:pt-0'

/** Signed out, the site already has its sidebar and its left edge, so signing in only fills them. */
export function AuthPage({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <aside className="fixed inset-y-0 left-0 flex w-60 flex-col gap-6 bg-nav p-3 max-lg:static max-lg:w-auto max-lg:px-[calc(var(--edge)-0.625rem)] max-lg:pb-2 max-lg:pt-[calc(0.5rem+env(safe-area-inset-top))]">
        <div className="px-2.5 py-1.5">
          <p className="text-base font-bold text-nav-ink">Internship Prep</p>
          <p className="text-2xs text-nav-muted">IIT Madras</p>
        </div>
        <div className="-mx-1.5 rounded-xl bg-nav-2 px-4 py-3 max-lg:hidden">
          <p className="text-2xs text-nav-muted">Roles you can prepare for</p>
          <ul className="mt-1.5 space-y-1.5 text-sm font-medium text-nav-ink">
            {ROLES.map((r) => (
              <li key={r.id}>{r.label}</li>
            ))}
          </ul>
        </div>
      </aside>

      <main className="lg:pl-60">
        <div className="mx-auto max-w-[90rem] px-12 py-10 max-lg:px-(--edge) max-lg:pt-6 max-lg:pb-[calc(2.5rem+var(--safe-bottom))]">
          <p className="max-w-[30ch] text-4xl font-semibold leading-tight text-balance max-lg:text-2xl">
            Practice, mock exams and past interview notes for internship season at IIT Madras
          </p>
          <div className="mt-10 grid gap-x-20 border-t border-line pt-8 max-lg:mt-6 max-lg:grid-cols-1 max-lg:gap-y-10 max-lg:pt-6 max-lg:*:max-w-xl lg:grid-cols-[24rem_minmax(0,1fr)]">
            {children}
            <dl className="max-w-xl divide-y divide-line-soft text-sm">
              {/* On a laptop these are in the panel on the left. */}
              <div className={cn(ROW, 'lg:hidden')}>
                <dt className="font-medium">Roles</dt>
                <dd className="text-muted">{ROLES.map((r) => r.label).join(', ')}</dd>
              </div>
              {INSIDE.map(([name, what]) => (
                <div key={name} className={cn(ROW, 'lg:nth-2:pt-0')}>
                  <dt className="font-medium">{name}</dt>
                  <dd className="text-muted">{what}</dd>
                </div>
              ))}
            </dl>
          </div>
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
  }, [])

  return (
    <div ref={heading} className="pb-2">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="mt-1 text-sm text-muted">{children}</p>
    </div>
  )
}
