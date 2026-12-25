import { useEffect, useRef } from 'react'
import { isWide } from '@/hooks/useWide'

/** For the box around a field and its buttons: when a phone's keyboard opens, all of it is scrolled into what is left. */
export function useAboveKeyboard() {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const show = () => {
      if (!isWide() && box.current?.contains(document.activeElement)) box.current.scrollIntoView({ block: 'nearest' })
    }
    window.visualViewport?.addEventListener('resize', show)
    return () => window.visualViewport?.removeEventListener('resize', show)
  }, [])
  return box
}
