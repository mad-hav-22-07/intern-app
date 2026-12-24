import { startTransition, useOptimistic } from 'react'
import { useSearchParams } from 'react-router-dom'

/**
 * Filters kept in the address. The router updates the address at low priority, so a box tied straight
 * to it drops letters. `params` changes at once and holds until the address has caught up.
 */
export function useFilterParams() {
  const [url, setUrl] = useSearchParams()
  const [params, setParams] = useOptimistic(url)

  const show = (next: URLSearchParams) =>
    startTransition(() => {
      setParams(next)
      setUrl(next, { replace: true })
    })
  /** An empty value takes the key out of the address. */
  const set = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    show(next)
  }
  return { params, set, show }
}
