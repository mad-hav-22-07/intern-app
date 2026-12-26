import { useSyncExternalStore } from 'react'

/** `device` follows the laptop's or phone's own setting, which is what everyone starts with. */
export type Theme = 'light' | 'dark' | 'device'

/** Also read by the script in `index.html`. It belongs to the browser, not the account, so signing out keeps it. */
const KEY = 'ipd.theme'
/** The `--nav` of each theme, for the bar a phone draws above the page. */
const BAR = { light: '#38242d', dark: '#2a1b22' }

const device = window.matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()

function current(): Theme {
  const saved = localStorage.getItem(KEY)
  return saved === 'light' || saved === 'dark' ? saved : 'device'
}

function apply() {
  const theme = current()
  const shown = theme === 'device' ? (device.matches ? 'dark' : 'light') : theme
  document.documentElement.dataset.theme = shown
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute('content', BAR[shown])
  listeners.forEach((listener) => listener())
}

/** Follows the device, and a choice made in another tab. */
export function watchTheme() {
  apply()
  device.addEventListener('change', apply)
  window.addEventListener('storage', apply)
}

export function chooseTheme(theme: Theme) {
  if (theme === 'device') localStorage.removeItem(KEY)
  else localStorage.setItem(KEY, theme)
  apply()
}

export function useTheme(): Theme {
  return useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }, current)
}
