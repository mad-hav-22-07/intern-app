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

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))
/** Random, so that a crowd that was refused together doesn't come back together. */
const aboutSeconds = (seconds: number) => seconds * (500 + Math.random() * 1000)

/** For a file that only part of a page needs, which is no reason to reload: asks for it up to 3 times more. */
export async function loadPart<T>(load: () => Promise<T>): Promise<T> {
  for (const seconds of [1, 2, 4]) {
    try {
      return await load()
    } catch {
      await pause(aboutSeconds(seconds))
    }
  }
  return load()
}

const keepers: (() => void)[] = []
/** `keep` puts away what only this tab knows, just before the page reloads by itself. */
export const beforeReload = (keep: () => void) => void keepers.push(keep)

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
    for (const seconds of reloads < 2 && navigator.onLine ? [1, 2, 4] : []) {
      await pause(aboutSeconds(seconds * (reloads + 1)))
      // A reply from Claude can take most of a minute.
      while (isSaving() && !stopped) await pause(500)
      if (stopped) return
      const reply = await fetch(window.location.href, { signal: AbortSignal.timeout(10_000) }).catch(() => null)
      if (stopped) return
      if (!reply?.ok || wouldLose()) continue
      sessionStorage.setItem(KEY, String(reloads + 1))
      for (const keep of keepers) keep()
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
