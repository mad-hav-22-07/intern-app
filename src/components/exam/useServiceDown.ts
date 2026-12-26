import { useEffect, useSyncExternalStore } from 'react'
import { askService, lastSeen, watchService } from '@/lib/judge'

const ASK_AGAIN_MS = 5 * 60_000

/**
 * Whether the outside service that runs code is down, so a student hears it before they write anything. Asks only
 * while `needed`, and not if it answered in the last five minutes. While it is down, asks until it is back.
 */
export function useServiceDown(needed: boolean) {
  const seen = useSyncExternalStore(watchService, lastSeen)

  useEffect(() => {
    if (!needed) return
    const wait = seen ? seen.at + ASK_AGAIN_MS - Date.now() : 0
    if (wait > 0 && !seen!.down) return
    let timer: ReturnType<typeof setTimeout>
    const ask = () => {
      void askService()
      // A busy answer or a lost connection changes nothing in `seen`, so this can't wait for that.
      if (seen?.down) timer = setTimeout(ask, ASK_AGAIN_MS)
    }
    timer = setTimeout(ask, Math.max(wait, 0))
    return () => clearTimeout(timer)
  }, [needed, seen])

  return needed && seen !== null && seen.down
}
