import { useCallback, useEffect, useMemo, useState } from 'react'
import { endsAt, type Competition } from '@/data/competitions'
import { useLeaving } from '@/hooks/useLeaving'
import { api, type ApiError } from '@/lib/api'
import { clearContestCache, fetchAllFeeds, type FeedResult } from '@/lib/contests'

/** Our listings merged with the Codeforces and LeetCode feeds. One failing doesn't hide the others. */
export function useContests() {
  const [listings, setListings] = useState<Competition[]>([])
  const [feeds, setFeeds] = useState<FeedResult[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const leaving = useLeaving()

  const load = useCallback(async () => {
    const { signal } = leaving.current
    setLoading(true)
    setError(null)
    await Promise.all([
      api.get<Competition[]>('/competitions', signal).then(setListings, (e: ApiError) => !signal.aborted && setError(e.message)),
      fetchAllFeeds().then(setFeeds),
    ])
    if (!signal.aborted) setLoading(false)
  }, [leaving])

  useEffect(() => {
    void load()
  }, [load])

  const refresh = useCallback(() => {
    clearContestCache()
    return load()
  }, [load])

  const all = useMemo<Competition[]>(
    () =>
      [...listings, ...feeds.flatMap((f) => f.items)]
        .filter((c) => endsAt(c) > Date.now())
        .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)),
    [listings, feeds],
  )

  return { all, feeds, error, loading, refresh }
}
