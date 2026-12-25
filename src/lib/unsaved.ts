import { useEffect } from 'react'

let places = 0

/** Says that this page holds something the student wrote and leaving would lose. */
export function useUnsaved(isUnsaved: boolean) {
  useEffect(() => {
    if (!isUnsaved) return
    places++
    return () => void places--
  }, [isUnsaved])
}

export const hasUnsaved = () => places > 0
