import { useEffect, useRef } from 'react'
import { useWide } from '@/hooks/useWide'

/**
 * On a phone what a run says is below the code, out of sight. Goes to it when `news` changes, unless that is because
 * another problem was opened.
 */
export function useShowBelow(problemId: string, news: unknown) {
  const wide = useWide()
  const below = useRef<HTMLDivElement>(null)
  const last = useRef({ problemId, news })

  useEffect(() => {
    const isNew = last.current.problemId === problemId && last.current.news !== news && news
    last.current = { problemId, news }
    if (wide || !isNew) return
    // Safari leaves the focus in the field when a button is pressed, and the keyboard open over the result.
    if (document.activeElement instanceof HTMLTextAreaElement) document.activeElement.blur()
    below.current!.scrollIntoView()
  }, [problemId, news])

  return below
}
