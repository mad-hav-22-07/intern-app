import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, api } from '@/lib/api'

/**
 * Loads a path, and again whenever the window gets focus. The last good answer stays while a new
 * one loads or after one fails; `stale` says it belongs to an earlier path. `missing` means the
 * server said 404, which also drops the old answer. Null loads nothing.
 */
export function useApi<T>(path: string | null) {
  const [loaded, setLoaded] = useState<{ path: string; data: T } | null>(null)
  const [failure, setFailure] = useState<ApiError | null>(null)
  const latest = useRef(0)

  const reload = useCallback(async () => {
    const call = ++latest.current
    setFailure(null)
    if (path === null) return
    try {
      const data = await api.get<T>(path)
      if (call === latest.current) setLoaded({ path, data })
    } catch (e) {
      if (call !== latest.current) return
      setFailure(e as ApiError)
      if ((e as ApiError).status === 404) setLoaded(null)
    }
  }, [path])

  useEffect(() => {
    void reload()
    window.addEventListener('focus', reload)
    return () => {
      latest.current++
      window.removeEventListener('focus', reload)
    }
  }, [reload])

  return {
    data: loaded?.data,
    stale: loaded?.path !== path,
    error: failure?.message ?? null,
    missing: failure?.status === 404,
    reload,
  }
}

/** Runs one change at a time. `busy` is the key of the one running, to disable its button. */
export function useAction(onDone: () => Promise<unknown>) {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const run = async (key: string, change: () => Promise<unknown>) => {
    setBusy(key)
    setError(null)
    try {
      await change()
      await onDone()
    } catch (e) {
      setError((e as Error).message)
      // A refusal usually means the page is out of date. No answer at all doesn't.
      if (e instanceof ApiError && e.status) await onDone()
    } finally {
      setBusy(null)
    }
  }

  return { busy, error, run }
}

/** The time, refreshed often enough for a start button to appear when a challenge opens. */
export function useNow() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10_000)
    return () => clearInterval(timer)
  }, [])
  return now
}
