import { useEffect, useState } from 'react'
import { startClock } from '@/lib/onClock'

/**
 * Counts from a fixed end time, because timers slow down in a hidden tab and stop while the laptop sleeps.
 * `startedAt` is for work that was already under way when the page loaded.
 */
export function useTimeLeft(minutes: number, running = true, startedAt?: number) {
  const left = (endsAt: number) => Math.min(minutes * 60, Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)))
  const [seconds, setSeconds] = useState(() => left((startedAt ?? Date.now()) + minutes * 60_000))

  useEffect(() => {
    if (!running) return
    const stopClock = startClock()
    const endsAt = (startedAt ?? Date.now()) + minutes * 60_000
    const t = setInterval(() => setSeconds(left(endsAt)), 1000)
    return () => {
      clearInterval(t)
      stopClock()
    }
  }, [minutes, running, startedAt])

  return seconds
}
