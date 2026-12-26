import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { z } from 'zod'
import { caseFeedback, type FeedbackInput, type FeedbackReply, type FeedbackStatus } from '@shared/contracts/feedback'
import { useApp } from '@/context/AppContext'
import { ApiError, api } from '@/lib/api'

/** The feedback, with the answer that it is about. */
const checkedAnswer = z.object({ answer: z.string(), feedback: caseFeedback })
export type CheckedAnswer = z.infer<typeof checkedAnswer>

type Failure = {
  /** What went wrong and what to do, in the server's words. */
  message: string
  /** False if pressing the button again can't help. */
  canRetry: boolean
}

/** Refusals that stay the same whatever the student writes. */
const FINAL = ['feedback_off', 'feedback_broken', 'feedback_spent', 'too_many_failed']

/** By roll number, for a shared laptop. */
const keyOf = (rollNo: string, savedAs: string) => `ipd.feedback.${rollNo}.${savedAs}`

/** Kept outside the page, so a check goes on while the student looks at another one. */
const underWay = new Map<string, 'checking' | Failure>()
const statuses = new Map<string, FeedbackStatus>()
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
const changed = () => listeners.forEach((listener) => listener())

async function loadStatus(rollNo: string, stop?: AbortSignal) {
  statuses.set(rollNo, await api.get<FeedbackStatus>('/feedback', stop))
  changed()
}

async function check(rollNo: string, key: string, input: FeedbackInput) {
  if (underWay.get(key) === 'checking') return
  underWay.set(key, 'checking')
  changed()
  try {
    const { feedback, checksLeftToday } = await api.post<FeedbackReply>('/feedback', input)
    const checked: CheckedAnswer = { answer: input.answer, feedback }
    localStorage.setItem(key, JSON.stringify(checked))
    statuses.set(rollNo, { on: true, checksLeftToday })
    underWay.delete(key)
  } catch (error) {
    underWay.set(key, {
      message: (error as Error).message,
      canRetry: !(error instanceof ApiError && FINAL.includes(error.code)),
    })
    // It may have been the last one, or have switched off. If this fails too, the message above still says enough.
    await loadStatus(rollNo).catch(() => undefined)
  }
  changed()
}

/** An older release may have saved another shape. */
const read = (saved: string | null) => checkedAnswer.safeParse(JSON.parse(saved ?? 'null')).data ?? null

/**
 * Checking the answer to one case, and the last feedback on it. Both stay in this browser. `savedAs` is for a
 * question that comes back on another day, when the old feedback is no longer about anything on the page.
 */
export function useFeedback(caseId: string, savedAs = caseId) {
  const { rollNo } = useApp().profile
  const key = keyOf(rollNo, savedAs)
  const status = useSyncExternalStore(subscribe, () => statuses.get(rollNo) ?? null)
  const now = useSyncExternalStore(subscribe, () => underWay.get(key) ?? null)
  const saved = useSyncExternalStore(subscribe, () => localStorage.getItem(key))
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const leaving = new AbortController()
    loadStatus(rollNo, leaving.signal).catch((e: Error) => !leaving.signal.aborted && setError(e.message))
    return () => leaving.abort()
  }, [rollNo, attempt])

  const failure = now === 'checking' ? null : now
  return {
    /** Whether it is on, and how many checks are left. Null until the server has answered. */
    status,
    /** Whether an answer can be sent today. */
    canCheck: Boolean(status?.on && status.checksLeftToday && failure?.canRetry !== false),
    /** Why the server didn't. */
    error,
    retry: () => {
      setError(null)
      setAttempt((n) => n + 1)
    },
    checking: now === 'checking',
    failure,
    checked: useMemo(() => read(saved), [saved]),
    check: (answer: string, solutionOpened: boolean) => void check(rollNo, key, { caseId, answer, solutionOpened }),
  }
}
