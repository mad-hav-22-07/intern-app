import { useCallback, useEffect, useMemo, useState } from 'react'
import { endsAt, type Competition } from '@/data/competitions'
import { api, type ApiError } from '@/lib/api'
import { clearContestCache, fetchAllFeeds, type FeedResult } from '@/lib/contests'

/** Our listings merged with the Codeforces and LeetCode feeds. One failing doesn't hide the others. */
export function useContests() {
  const [listings, setListings] = useState<Competition[]>([])
  const [feeds, setFeeds] = useState<FeedResult[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    await Promise.all([
      api.get<Competition[]>('/competitions').then(setListings, (e: ApiError) => setError(e.message)),
      fetchAllFeeds().then(setFeeds),
    ])
    setLoading(false)
  }, [])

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
