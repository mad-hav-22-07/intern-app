import { useEffect, useRef } from 'react'

/** Its signal ends when the student leaves the page or dialog that calls this. Read `current` when sending. */
export function useLeaving() {
  const leaving = useRef(new AbortController())
  useEffect(() => {
    leaving.current = new AbortController()
    return () => leaving.current.abort()
  }, [])
  return leaving
}
