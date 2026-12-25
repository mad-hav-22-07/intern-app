import { useMemo } from 'react'
import { useApp } from '@/context/AppContext'
import type { Resource, ResourceKind } from '@/data/roles'
import { useTrackProgress } from '@/lib/useTrackProgress'

export const KIND: Record<ResourceKind, string> = {
  sheet: 'Problem set',
  book: 'Book',
  course: 'Course',
  video: 'Video',
  platform: 'Website',
  doc: 'Reading',
  alert: 'Alerts',
  project: 'Project',
}

export type ResourceState = {
  isDone: boolean
  /** Items ticked in the tracker. Null when there is no tracker, or it is still loading. `next` is set once one is ticked. */
  items: { done: number; total: number; lastTick: number; next?: string } | null
  effort?: string
}

/**
 * A resource with a tracker is done when every item in it is. The rest have one checkbox. It is still `loading` after
 * the trackers have `failed` to arrive, until a `retry` gets them.
 */
export function useResourceState() {
  const { done } = useApp()
  const { data: progress, failed, retry } = useTrackProgress()

  const stateOf = useMemo(() => {
    const position = new Map(done.map((id, i) => [id, i]))
    const ticked = new Set(progress ? done.flatMap(progress.copiesOf) : done)
    return (r: Resource): ResourceState => {
      if (!r.track) return { isDone: ticked.has(r.id), items: null, effort: r.effort }
      if (!progress) return { isDone: false, items: null }
      const ids = progress.itemsByTrack[r.track]
      const count = ids.filter((id) => ticked.has(id)).length
      // Ticks made in this tracker, not ones it shares with another list.
      const lastTick = Math.max(-1, ...ids.flatMap((id) => position.get(id) ?? []))
      return {
        isDone: count === ids.length,
        items: {
          done: count,
          total: ids.length,
          lastTick,
          next: lastTick < 0 ? undefined : progress.nextIn(r.track, ticked, done[lastTick]),
        },
        effort: progress.effortByTrack[r.track],
      }
    }
  }, [done, progress])

  return { stateOf, loading: progress === null, failed, retry }
}
