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
  const latest = useRef(0)

  const reload = useCallback(async () => {
    const call = ++latest.current
    setError(null)
    setLoading(true)
    try {
      const data = await api.get<T>(path)
      if (call === latest.current) setLoaded({ path, data })
    } catch (e) {
      if (call === latest.current) setError((e as Error).message)
    } finally {
      if (call === latest.current) setLoading(false)
    }
  }, [path])

  useEffect(() => {
    void reload()
    return () => void latest.current++
  }, [reload])

  return { data: loaded?.data, stale: loaded?.path !== path, loading, error, reload }
}
