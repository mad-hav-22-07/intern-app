import { lazy, Suspense, useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useApp } from '@/context/AppContext'
import { useRole } from '@/context/useRole'
import { hasSeenTour, onStartTour, rememberTour } from './tour'

// Without its file there is no tour. An error here would take down the page behind it, even a paper.
const TourSteps = lazy(() => import('./TourSteps').catch(() => ({ default: () => undefined })))

/**
 * Opens by itself on a student's first visit to Home with a role, and from `startTour()` on any page. On a phone
 * what it points at is in the menu, which `onOpen` and `onClose` open and close.
 */
export function TourOpener({ onOpen, onClose }: { onOpen?: () => void; onClose?: () => void }) {
  const { profile } = useApp()
  const { role } = useRole()
  const isHome = useLocation().pathname === '/'
  const [isOn, setIsOn] = useState(false)

  useEffect(() => {
    const start = () => {
      // Without a role it leaves the role out, so it still opens once they have one.
      if (role) rememberTour(profile.rollNo)
      onOpen?.()
      setIsOn(true)
    }
    // Something else may be asking the student a question. Then it waits for their next visit to Home.
    if (isHome && role && !hasSeenTour(profile.rollNo) && !document.querySelector('[role="dialog"]')) start()
    return onStartTour(start)
  }, [isHome, role, profile.rollNo])

  const stop = () => {
    setIsOn(false)
    onClose?.()
  }
  return (
    <Suspense>
      {isOn && <TourSteps onClose={stop} />}
    </Suspense>
  )
}
