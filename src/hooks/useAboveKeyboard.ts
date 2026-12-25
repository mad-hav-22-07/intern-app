import { useEffect, useRef } from 'react'
import { isWide } from '@/hooks/useWide'

/**
 * For the box around a field and its buttons. A phone scrolls to the field above its keyboard, but not to the buttons
 * under it. This brings all of the box into what the keyboard leaves, if it fits there.
 */
export function useAboveKeyboard() {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const view = window.visualViewport
    const show = () => {
      const el = box.current
      if (isWide() || !el?.contains(document.activeElement)) return
      const bar = document.querySelector('[data-bar]')?.clientHeight ?? 0
      if (el.offsetHeight < view!.height - bar) el.scrollIntoView({ block: 'nearest' })
    }
    view?.addEventListener('resize', show)
    return () => view?.removeEventListener('resize', show)
  }, [])
  return box
}
