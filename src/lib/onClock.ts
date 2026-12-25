import { useEffect, useSyncExternalStore } from 'react'
import { raise } from './tabs'

/** Raised by every tab with something that `startClock` or `useNoInterruptions` protects. */
export const ON_CLOCK = 'ipd.clock'

let running = 0
const listeners = new Set<() => void>()

function count(by: number) {
  running += by
  for (const listener of listeners) listener()
}

/** Nothing may interrupt the student until the returned function is called. */
export function startClock(): () => void {
  const lower = raise(ON_CLOCK)
  count(1)
  return () => {
    lower()
    count(-1)
  }
}

/**
 * Holds challenges back while `isBusy`, for work without a clock of `useTimeLeft`: an interview with Claude, or a
 * reply about the student's own work that is on its way.
 */
export function useNoInterruptions(isBusy: boolean) {
  useEffect(() => (isBusy ? startClock() : undefined), [isBusy])
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Whether nothing may interrupt this tab now. */
export const useOnClock = () => useSyncExternalStore(subscribe, () => running > 0)
