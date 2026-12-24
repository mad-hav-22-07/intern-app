import { useEffect, useState } from 'react'

const load = () =>
  Promise.all([import('@/data/quant'), import('@/data/sameQuestion')]).then(
    ([{ STUDY_TRACKS, trackItemIds }, { copiesOf }]) => ({
      itemsByTrack: Object.fromEntries(STUDY_TRACKS.map((t) => [t.id, trackItemIds(t)])),
      effortByTrack: Object.fromEntries(STUDY_TRACKS.map((t) => [t.id, t.effort])),
      copiesOf,
    }),
  )
type TrackProgress = Awaited<ReturnType<typeof load>>

let cached: TrackProgress | null = null

/** What the trackers hold. Null until its own download, about 260 KB, has arrived. */
export function useTrackProgress() {
  const [data, setData] = useState(cached)

  useEffect(() => {
    if (cached) return
    let alive = true
    load().then((loaded) => {
      cached = loaded
      if (alive) setData(loaded)
    })
    return () => {
      alive = false
    }
  }, [])

  return data
}
