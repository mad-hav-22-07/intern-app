import { useEffect, useState } from 'react'

export type BrowserNotices = 'unsupported' | 'off' | 'on' | 'blocked'

const keyOf = (rollNo: string) => `ipd.notify.${rollNo}`

let able: boolean | undefined

/**
 * Chrome on Android has `Notification` but throws when a page makes one. Before permission is given nothing shows,
 * so trying is safe. After that it would show, so `notify` finds out with the first real one.
 */
function canNotify(): boolean {
  if (!('Notification' in window)) return false
  if (able === undefined && Notification.permission !== 'granted') {
    try {
      new Notification('')
      able = true
    } catch {
      able = false
    }
  }
  return able ?? true
}

/** The browser asks once per site, so a student on a shared laptop has a switch of their own. */
export function browserNotices(rollNo: string): BrowserNotices {
  if (!canNotify()) return 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  return Notification.permission === 'granted' && localStorage.getItem(keyOf(rollNo)) ? 'on' : 'off'
}

export function notify(title: string, options: NotificationOptions) {
  let notification: Notification
  try {
    notification = new Notification(title, options)
  } catch {
    able = false
    return
  }
  notification.onclick = () => {
    window.focus()
    notification.close()
  }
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
