import { Suspense, useEffect, useState, type ReactNode } from 'react'
import { Outlet, useLocation, useNavigationType } from 'react-router-dom'
import { TourOpener } from '@/components/tour/TourOpener'
import { useChallenges } from '@/context/ChallengesContext'
import { phoneToTop, useWide } from '@/hooks/useWide'
import { keepFocus } from '@/lib/keepFocus'
import { ErrorBoundary } from './ErrorBoundary'
import { Loading } from './Loading'
import { PhoneBar, Sidebar, titleFor, usePlace } from './Nav'

/** What a list opens at its own address. */
const OPENS = ['paper', 'challenge', 'round', 'fixed', 'interview']

export default function Shell() {
  const { setPopupSlot } = useChallenges()
  const { pathname, search } = useLocation()
  const isGoingBack = useNavigationType() === 'POP'
  const place = usePlace()
  const wide = useWide()

  useEffect(() => {
    window.scrollTo(0, 0)
    document.title = `${titleFor(place)} · Internship Prep`
  }, [pathname, place])

  const params = new URLSearchParams(search)
  const opened = OPENS.map((name) => params.get(name)).join()
  // Going back, the browser finds their place in the list again.
  useEffect(() => {
    if (isGoingBack) return
    phoneToTop()
    // The link or button that led here has gone, and the keyboard's place with it.
    if (document.activeElement === document.body) keepFocus()
  }, [pathname, opened])

  return (
    <div className="min-h-dvh">
      <a
        href="#content"
        className="fixed left-64 top-3 z-50 -translate-y-20 rounded-lg bg-accent px-3 py-2 text-sm font-medium text-accent-fg focus:translate-y-0 max-lg:left-3"
      >
        Skip to content
      </a>

      {wide ? <Sidebar /> : <PhoneBar />}

      {/* Between the sidebar and the page, so the keyboard reaches the popup without passing either. */}
      <div ref={setPopupSlot} />

      <main id="content" tabIndex={-1} className="outline-none lg:pl-60">
        <div className="mx-auto max-w-[90rem] px-12 py-10 max-lg:px-(--edge) max-lg:pt-6 max-lg:pb-[calc(2.5rem+max(var(--safe-bottom),var(--keyboard)))]">
          <ErrorBoundary key={pathname}>
            <Suspense fallback={<Loading />}>
              <Arriving still={isGoingBack || OPENS.some((name) => params.has(name))}>
                <Outlet />
              </Arriving>
            </Suspense>
          </ErrorBoundary>
        </div>
      </main>

      {/* A new page closes it. */}
      {wide && <TourOpener key={pathname} />}
    </div>
  )
}

/**
 * A page they go to eases in, once its code is there. One they go back to is where they left it, and a paper is still
 * from the start, because its clock runs and its bar on a phone is fixed. What changes on the page later is still too.
 */
function Arriving({ still, children }: { still: boolean; children: ReactNode }) {
  const [className] = useState(still ? undefined : 'anim-page')
  return <div className={className}>{children}</div>
}
