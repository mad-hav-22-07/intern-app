import { useEffect, useState } from 'react'
import { startClock } from '@/lib/onClock'

/** Counts from a fixed end time, because timers slow down in a hidden tab and stop while the laptop sleeps. */
export function useTimeLeft(minutes: number, running = true) {
  const [seconds, setSeconds] = useState(minutes * 60)

  useEffect(() => {
    if (!running) return
    const stopClock = startClock()
    const endsAt = Date.now() + minutes * 60_000
    const t = setInterval(() => setSeconds(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))), 1000)
    return () => {
      clearInterval(t)
      stopClock()
    }
  }, [minutes, running])

  return seconds
}
