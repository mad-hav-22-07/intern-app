import { useSyncExternalStore } from 'react'
import { raise } from './tabs'

/** Raised by every tab with a paper, round, interview or case on a running clock. */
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

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Whether a clock is running in this tab. */
export const useOnClock = () => useSyncExternalStore(subscribe, () => running > 0)
