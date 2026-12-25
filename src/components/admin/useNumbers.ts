import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '@/lib/api'

/**
 * Loads a path when it is shown and when `reload` is called, never by itself: a read here can wake the
 * database or cost money on AWS. The last answer stays until the next; `stale` says it is for another path.
 */
export function useNumbers<T>(path: string) {
  const [loaded, setLoaded] = useState<{ path: string; data: T } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const latest = useRef(new AbortController())

  const reload = useCallback(async () => {
    latest.current.abort()
    const { signal } = (latest.current = new AbortController())
    setError(null)
    setLoading(true)
    try {
      const data = await api.get<T>(path, signal)
      if (!signal.aborted) setLoaded({ path, data })
    } catch (e) {
      if (!signal.aborted) setError((e as Error).message)
    } finally {
      if (!signal.aborted) setLoading(false)
    }
  }, [path])

  useEffect(() => {
    void reload()
    return () => latest.current.abort()
  }, [reload])

  return { data: loaded?.data, stale: loaded?.path !== path, loading, error, reload }
}
