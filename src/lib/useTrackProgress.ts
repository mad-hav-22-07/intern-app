import { useEffect, useState } from 'react'
import { loadPart } from '@/lib/missingFile'

/** What to do next in a tracker: the first item left after the latest one ticked. */
export function nextItem<T extends { id: string }>(items: T[], ticked: Set<string>, latest?: string) {
  const from = items.findIndex((item) => item.id === latest) + 1
  return [...items.slice(from), ...items.slice(0, from)].find((item) => !ticked.has(item.id))
}

const load = () =>
  Promise.all([import('@/data/quant'), import('@/data/sameQuestion')]).then(
    ([{ STUDY_TRACKS, TRACK_MAP, trackItemIds }, { copiesOf }]) => ({
      /** The name of the next item in a tracker. */
      nextIn(track: string, ticked: Set<string>, latest: string) {
        const items = TRACK_MAP[track].groups.flatMap((group) =>
          group.items.map((item) => ({ id: item.id, name: item.title ?? `${group.title}, number ${item.label}` })),
        )
        return nextItem(items, ticked, latest)?.name
      },
      itemsByTrack: Object.fromEntries(STUDY_TRACKS.map((t) => [t.id, trackItemIds(t)])),
      effortByTrack: Object.fromEntries(STUDY_TRACKS.map((t) => [t.id, t.effort])),
      copiesOf,
    }),
  )
type TrackProgress = Awaited<ReturnType<typeof load>>

let cached: TrackProgress | null = null

/** What the trackers hold, in `data`. Null until its own download, about 260 KB, has arrived. */
export function useTrackProgress() {
  const [data, setData] = useState(cached)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (cached) return
    let alive = true
    loadPart(load).then(
      (loaded) => {
        cached = loaded
        if (alive) setData(loaded)
      },
      () => alive && setFailed(true),
    )
    return () => {
      alive = false
    }
  }, [attempt])

  const retry = () => {
    setFailed(false)
    setAttempt((n) => n + 1)
  }
  return { data, failed, retry }
}
