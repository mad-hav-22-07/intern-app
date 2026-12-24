import { useMemo } from 'react'
import { useApp } from '@/context/AppContext'
import { copiesOf } from '@/data/sameQuestion'

/** Ticks where a question listed in several places counts as one. Only the id that was clicked is saved. */
export function useTicks() {
  const { done, toggleDone, setManyDone } = useApp()
  const ticked = useMemo(() => new Set(done.flatMap(copiesOf)), [done])

  return {
    ticked,
    toggle: (id: string) => (ticked.has(id) ? setManyDone(copiesOf(id), false) : toggleDone(id)),
    setMany: (ids: string[], value: boolean) =>
      setManyDone(value ? ids.filter((id) => !ticked.has(id)) : ids.flatMap(copiesOf), value),
  }
}
