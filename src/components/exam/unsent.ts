import { useCallback, useEffect, useState } from 'react'
import type { ExamPaper, StartedExam } from '@shared/contracts/exams'
import type { Challenge } from '@shared/contracts/friends'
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

/** A paper whose clock is running. A phone drops a page it needs the memory of, and must not lose the answers with it. */
export type OpenPaper = {
  paper: ExamPaper
  challenge?: Challenge
  started: StartedExam
  startedAt: number
  idx: number
  picked: (number | null)[]
  flagged: number[]
  visited: number[]
}

export const openKey = (rollNo: string, slot: string) => `ipd.paper.${rollNo}.${slot}`
const readOpen = (rollNo: string, slot: string): OpenPaper | null =>
  JSON.parse(localStorage.getItem(openKey(rollNo, slot)) ?? 'null')
const slotOf = ({ challenge, paper }: OpenPaper) => challenge?.id ?? paper.id

export const isOver = ({ paper, startedAt }: OpenPaper) => Date.now() >= startedAt + paper.minutes * 60_000

/** The slot is the one of `unsent`. Alone, a paper left blank until the time ran out counts as never taken. */
export function openPaper(rollNo: string, slot: string): OpenPaper | null {
  const open = readOpen(rollNo, slot)
  return open && !open.challenge && isOver(open) && open.picked.every((p) => p === null) ? null : open
}

/** The same paper as last saved, by whichever tab. Null once one of them has handed it in. */
export function latestOf(rollNo: string, open: OpenPaper): OpenPaper | null {
  const kept = readOpen(rollNo, slotOf(open))
  return kept?.started.seed === open.started.seed ? kept : null
}

export const keepOpen = (rollNo: string, open: OpenPaper) =>
  localStorage.setItem(openKey(rollNo, slotOf(open)), JSON.stringify(open))

export const forgetOpen = (rollNo: string, slot: string) => localStorage.removeItem(openKey(rollNo, slot))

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
