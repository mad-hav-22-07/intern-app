import { useSyncExternalStore } from 'react'

/** Why a request is being sent again by itself: no copy of the server was free, or the database is starting up. */
export type Why = 'busy' | 'waking'

/** Most second tries work, so a shorter wait is never mentioned. */
export const SHOW_AFTER_MS = 2000

const shown = new Map<object, Why>()
const listeners = new Set<() => void>()
const changed = () => listeners.forEach((listener) => listener())

/** One request that is sent again until `end`. */
export function startWaiting(why: Why) {
  const request = { why }
  const timer = setTimeout(() => {
    shown.set(request, request.why)
    changed()
  }, SHOW_AFTER_MS)
  return {
    now(why: Why) {
      request.why = why
      if (!shown.has(request)) return
      shown.set(request, why)
      changed()
    },
    end() {
      clearTimeout(timer)
      if (shown.delete(request)) changed()
    },
  }
}

/** Waking comes first, because it takes longer. Null while nothing has to wait. */
export function whyWaiting(): Why | null {
  const reasons = [...shown.values()]
  return reasons.includes('waking') ? 'waking' : (reasons[0] ?? null)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useWhyWaiting = () => useSyncExternalStore(subscribe, whyWaiting)

/** What to tell a student who is waiting. */
export const WAITING: Record<Why, { title: string; text: string }> = {
  waking: {
    title: 'The site is starting up',
    text: 'Nobody has used it for a while, so this can take 30 seconds. There is no need to reload.',
  },
  busy: {
    title: 'The site is full right now',
    text: 'Many students are here at the same moment. This page asks again by itself, so there is no need to reload.',
  },
}
