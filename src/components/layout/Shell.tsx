import { Suspense, useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { TourOpener } from '@/components/tour/TourOpener'
import { useChallenges } from '@/context/ChallengesContext'
import { useWide } from '@/hooks/useWide'
import { ErrorBoundary } from './ErrorBoundary'
import { Loading } from './Loading'
import { PhoneBar, Sidebar, titleFor, usePlace } from './Nav'

export default function Shell() {
  const { setPopupSlot } = useChallenges()
  const { pathname } = useLocation()
  const place = usePlace()
  const wide = useWide()

  useEffect(() => {
    window.scrollTo(0, 0)
    document.title = `${titleFor(place)} · Internship Prep`
  }, [pathname, place])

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
        <div className="mx-auto max-w-[90rem] px-12 py-10 max-lg:px-(--edge) max-lg:pt-6 max-lg:pb-[calc(2.5rem+var(--safe-bottom))]">
          <ErrorBoundary key={pathname}>
            <Suspense fallback={<Loading />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </div>
      </main>

      {/* A new page closes it. */}
      {wide && <TourOpener key={pathname} />}
    </div>
  )
}
