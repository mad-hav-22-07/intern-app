import { useCallback, useEffect, useRef, useState } from 'react'
import { isWide } from '@/hooks/useWide'

// A browser can't say what is in the other tab. It can say that this one was hidden or left fullscreen,
// so those are what we count and show the student. On a phone, another app or a locked screen hides it too.

export type ProctorState = {
  supported: boolean
  fullscreen: boolean
  /** Times the page was hidden while the clock ran. */
  tabSwitches: number
  /** Times fullscreen was left while the clock ran. */
  fullscreenExits: number
  /** Paste attempts refused by the editor. */
  blockedPastes: number
  /** Browsers only allow this from a click. */
  enter: () => Promise<boolean>
  leave: () => void
  countBlockedPaste: () => void
  reset: () => void
}

const isFullscreen = () => !!document.fullscreenElement

/** A phone locks itself within a minute of someone only reading, and that would count as leaving the round. */
function useScreenOn(active: boolean) {
  useEffect(() => {
    if (!active || isWide() || !('wakeLock' in navigator)) return
    let lock: Promise<WakeLockSentinel | undefined> | undefined
    // The phone takes it back whenever the page is hidden, and may refuse when its battery is low.
    const ask = () => {
      if (document.visibilityState === 'visible') lock = navigator.wakeLock.request('screen').catch(() => undefined)
    }
    ask()
    document.addEventListener('visibilitychange', ask)
    return () => {
      document.removeEventListener('visibilitychange', ask)
      void lock?.then((held) => held?.release())
    }
  }, [active])
}

export function useProctor(active: boolean): ProctorState {
  // An iPhone has neither. The browser inside another app, such as WhatsApp, can have the function and not allow it.
  const supported = document.fullscreenEnabled === true && typeof document.documentElement.requestFullscreen === 'function'

  const [fullscreen, setFullscreen] = useState(isFullscreen)
  const [tabSwitches, setTabSwitches] = useState(0)
  const [fullscreenExits, setFullscreenExits] = useState(0)
  const [blockedPastes, setBlockedPastes] = useState(0)

  // Read inside listeners so they can stay mounted for the life of the round.
  const activeRef = useRef(active)
  activeRef.current = active

  useEffect(() => {
    const onFsChange = () => {
      const now = isFullscreen()
      setFullscreen(now)
      if (!now && activeRef.current) setFullscreenExits((n) => n + 1)
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden' && activeRef.current) setTabSwitches((n) => n + 1)
    }

    document.addEventListener('fullscreenchange', onFsChange)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  const enter = useCallback(async () => {
    if (!supported) return false
    try {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
      // Escape is also how a keyboard leaves the editor. In Chrome and Edge it then leaves fullscreen only when held.
      const { keyboard } = navigator as Navigator & { keyboard?: { lock: (keys: string[]) => Promise<void> } }
      void keyboard?.lock(['Escape']).catch(() => {})
      // Resolving is not the same as being in fullscreen; ask the document.
      return isFullscreen()
    } catch {
      // Denied by policy, or the gesture had already expired.
      return isFullscreen()
    }
  }, [supported])

  const leave = useCallback(() => {
    if (isFullscreen()) document.exitFullscreen().catch(() => {})
  }, [])

  const reset = useCallback(() => {
    setTabSwitches(0)
    setFullscreenExits(0)
    setBlockedPastes(0)
  }, [])

  const countBlockedPaste = useCallback(() => setBlockedPastes((n) => n + 1), [])

  useScreenOn(active)

  // Leaving the round by any route also leaves fullscreen.
  useEffect(() => () => { if (isFullscreen()) document.exitFullscreen().catch(() => {}) }, [])

  return {
    supported,
    fullscreen,
    tabSwitches,
    fullscreenExits,
    blockedPastes,
    enter,
    leave,
    countBlockedPaste,
    reset,
  }
}
