import { isSaving } from '@/lib/api'

const KEY = 'ipd.reloads.page'

/** The address this page was opened at, and how often `reloadWhenReady` has already reloaded it there. */
const openedAt = window.location.pathname
const reloadsBefore = Number(sessionStorage.getItem(KEY))
sessionStorage.removeItem(KEY)

/**
 * Safari and every browser on an iPhone keep a refused script, and use it again even after a reload, until the page
 * asks for the same address in another way. There the refused ones are listed with no size.
 */
function forgetRefused() {
  const files = performance.getEntriesByType('resource') as PerformanceResourceTiming[]
  for (const { name, initiatorType, decodedBodySize } of files) {
    if (!name.startsWith(`${window.location.origin}/assets/`) || decodedBodySize || initiatorType === 'fetch') continue
    void fetch(name, { cache: 'reload' }).catch(() => undefined)
  }
}
// The list ends at 250 otherwise, and a page left open asks the server for something every few seconds.
performance.setResourceTimingBufferSize?.(10_000)

const missing = new WeakSet<Error>()
window.addEventListener('vite:preloadError', ({ payload }) => {
  missing.add(payload)
  forgetRefused()
})

/** True if a file of the site was refused, or is gone since a release. */
export const isMissingFile = (error: Error) => missing.has(error)

/** Something is still being saved, or the browser would ask before it leaves, because a paper is open. */
const wouldLose = () => isSaving() || !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))

/**
 * Reloads once the server answers, at most twice at one address. Only call it where the page is already gone. It returns
 * a way to stop, for when the student moves on: a reload could then cost them what they write next.
 */
export function reloadWhenReady(onGiveUp: () => void) {
  const reloads = window.location.pathname === openedAt ? reloadsBefore : 0
  let stopped = false

  async function start() {
    // At random moments, so that a crowd that was refused together doesn't come back together.
    for (const seconds of reloads < 2 ? [1, 2, 4] : []) {
      await new Promise((done) => setTimeout(done, seconds * (reloads + 1) * (500 + Math.random() * 1000)))
      if (stopped) return
      const reply = await fetch(window.location.href, { signal: AbortSignal.timeout(10_000) }).catch(() => null)
      if (stopped) return
      if (!reply?.ok || wouldLose()) continue
      sessionStorage.setItem(KEY, String(reloads + 1))
      window.location.reload()
      return
    }
    onGiveUp()
  }

  void start()
  return () => {
    stopped = true
  }
}
