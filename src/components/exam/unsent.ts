import { useCallback, useEffect, useState } from 'react'
import { useApp } from '@/context/AppContext'
import { ApiError, api } from '@/lib/api'

// Keyed by student too, so a shared laptop can't send one person's work as another's.
const key = (rollNo: string, slot: string) => `ipd.unsent.${rollNo}.${slot}`

/** Finished work the server never confirmed. The slot is a challenge's id, or a paper's when alone. */
export function unsent<T>(rollNo: string, slot: string): T | null {
  return JSON.parse(localStorage.getItem(key(rollNo, slot)) ?? 'null')
}

/** Sends finished work as soon as it is shown, and keeps it in the browser until the server has it. */
export function useSend<T>(path: string, work: object, slot: string) {
  const { rollNo } = useApp().profile
  const [body] = useState(work)
  const [reply, setReply] = useState<T | null>(null)
  const [error, setError] = useState<ApiError | null>(null)

  const send = useCallback(async () => {
    setError(null)
    try {
      setReply(await api.post<T>(path, body))
      localStorage.removeItem(key(rollNo, slot))
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      setError(e)
      if (isFinal(e)) localStorage.removeItem(key(rollNo, slot))
    }
  }, [path, body, rollNo, slot])

  useEffect(() => {
    localStorage.setItem(key(rollNo, slot), JSON.stringify(body))
    void send()
  }, [send, rollNo, slot, body])

  return { reply, error: error?.message, canRetry: error !== null && !isFinal(error), send }
}

/** The server read it and said no, so sending it again can't help. */
const isFinal = (e: ApiError) => [400, 404, 409].includes(e.status)
