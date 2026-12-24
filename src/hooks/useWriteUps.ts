import { useEffect, useState } from 'react'

type Loaded = typeof import('@/data/writeUps')

/** The links are larger than the pages that show them, so they load on their own, once `wanted`. */
export function useWriteUps(wanted = true) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!wanted) return
    let mounted = true
    import('@/data/writeUps').then(
      (result) => mounted && setLoaded(result),
      () => mounted && setFailed(true),
    )
    return () => {
      mounted = false
    }
  }, [wanted, attempt])

  const retry = () => {
    setFailed(false)
    setAttempt((n) => n + 1)
  }
  return { loaded, failed, retry }
}
