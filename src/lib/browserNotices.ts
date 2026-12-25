import { useEffect, useState } from 'react'

export type BrowserNotices = 'unsupported' | 'off' | 'on' | 'blocked'

const keyOf = (rollNo: string) => `ipd.notify.${rollNo}`

/** The browser asks once per site, so a student on a shared laptop has a switch of their own. */
export function browserNotices(rollNo: string): BrowserNotices {
  if (!('Notification' in window)) return 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  return Notification.permission === 'granted' && localStorage.getItem(keyOf(rollNo)) ? 'on' : 'off'
}

export function useBrowserNotices(rollNo: string) {
  const [state, setState] = useState(() => browserNotices(rollNo))

  // The student may have changed it in the browser's own settings, or in another tab.
  useEffect(() => {
    const check = () => setState(browserNotices(rollNo))
    window.addEventListener('focus', check)
    return () => window.removeEventListener('focus', check)
  }, [rollNo])

  return {
    state,
    /** Only from a click: the browser shows its question. */
    async turnOn() {
      await Notification.requestPermission()
      localStorage.setItem(keyOf(rollNo), 'on')
      setState(browserNotices(rollNo))
    },
    turnOff() {
      localStorage.removeItem(keyOf(rollNo))
      setState(browserNotices(rollNo))
    },
  }
}
