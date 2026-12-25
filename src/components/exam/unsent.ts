import { useCallback, useEffect, useState } from 'react'
import { ApiError, api } from '@/lib/api'

/** Where `endedRounds.ts` keeps a coding round. Here, because that file needs every coding problem's data. */
export const roundKey = (rollNo: string, id: string) => `ipd.round.${rollNo}.${id}`

// Keyed by student too, so a shared laptop can't send one person's work as another's.
const key = (rollNo: string, slot: string) => `ipd.unsent.${rollNo}.${slot}`

/** The answers to a paper that the server never confirmed. The slot is a challenge's id, or the paper's when alone. */
export function unsent<T>(rollNo: string, slot: string): T | null {
  return JSON.parse(localStorage.getItem(key(rollNo, slot)) ?? 'null')
}

export const keepUnsent = (rollNo: string, slot: string, work: object) =>
  localStorage.setItem(key(rollNo, slot), JSON.stringify(work))

export const forgetUnsent = (rollNo: string, slot: string) => localStorage.removeItem(key(rollNo, slot))

/**
 * Sends finished work as soon as it is shown. The browser has kept a copy, and `onSettled` is told once that
 * copy is no longer needed: the server has it, or has `refused` it for good.
 */
export function useSend<T>(path: string, work: object, onSettled: (refused: boolean) => void) {
  const [first] = useState({ work, onSettled })
  const [reply, setReply] = useState<T | null>(null)
  const [error, setError] = useState<ApiError | null>(null)

  const send = useCallback(async () => {
    setError(null)
    try {
      setReply(await api.post<T>(path, first.work))
      first.onSettled(false)
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      setError(e)
      if (isFinal(e)) first.onSettled(true)
    }
  }, [path, first])

  useEffect(() => {
    void send()
  }, [send])

  return { reply, error: error?.message, canRetry: error !== null && !isFinal(error), send }
}

/** The server read it and said no, so sending it again can't help. */
const isFinal = (e: ApiError) => [400, 404, 409].includes(e.status)
