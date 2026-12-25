import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { z } from 'zod'
import { canBeSeen, roleId } from '@shared/contracts/common'
import {
  INTERVIEW_ERRORS,
  interviewReview,
  type HintInput,
  type HintReply,
  type InterviewErrorCode,
  type InterviewEvent,
  type InterviewReview,
  type InterviewSoFar,
  type InterviewStart,
  type InterviewStatus,
  type StartedInterview,
} from '@shared/contracts/interviews'
import { useApp } from '@/context/AppContext'
import { ApiError, api } from '@/lib/api'

const MAX_FINISHED = 10

/** The interviewer's words, and which question they belong to. */
const line = z.object({
  asked: z.string(),
  hint: z.string().nullable(),
  /** From 1. */
  question: z.number(),
  /** 0 for the question itself. */
  followUp: z.number(),
})
const interview = z.object({
  id: z.string(),
  roundId: z.string(),
  role: roleId,
  /** How many the round has, without follow-ups. */
  questions: z.number(),
  startedAt: z.number(),
  /** Every answer the interviewer has replied to, oldest first. */
  said: z.array(line.extend({ answer: z.string() })),
  /** What waits for an answer. Null once the interview is over. */
  now: line.nullable(),
  review: interviewReview.nullable(),
})
export type Interview = z.infer<typeof interview>
export type Said = Interview['said'][number]

export type Failure = {
  /** What went wrong and what to do. */
  message: string
  offer: (typeof INTERVIEW_ERRORS)[InterviewErrorCode]
}
type Step = 'turn' | 'hint' | 'review'
/** What is going on in one interview. `heard` is what has arrived of the interviewer's next line. */
type UnderWay = { step: Step; heard: string; failure: Failure | null }

const CUT_OFF: Failure = {
  message: 'The connection dropped before the interviewer replied. Your answer is still here, so send it again.',
  offer: 'send again',
}

const LIST = 'ipd.interviews.'
/** By roll number, for a shared laptop. */
const listKey = (rollNo: string) => LIST + rollNo
/** On its own, so typing doesn't write every review again. */
const draftKey = (rollNo: string, id: string) => `ipd.draft.${rollNo}.interview.${id}`

/** Kept outside the page, so a reply still arrives while the student looks at another one. */
const underWay = new Map<string, UnderWay>()
const listeners = new Set<() => void>()
const changed = () => listeners.forEach((listener) => listener())
// The interview went on in another tab, so what failed in this one is about an older line.
window.addEventListener('storage', ({ key }) => {
  if (!key?.startsWith(LIST)) return
  for (const [id, { failure }] of underWay) if (failure) underWay.delete(id)
})
function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

/** An older release may have saved another shape. */
const parse = (saved: string | null): Interview[] =>
  (JSON.parse(saved ?? '[]') as unknown[]).flatMap((one) => interview.safeParse(one).data ?? [])
const read = (rollNo: string) => parse(localStorage.getItem(listKey(rollNo)))
const draftOf = (rollNo: string, id: string) => localStorage.getItem(draftKey(rollNo, id)) ?? ''

function write(rollNo: string, interviews: Interview[]) {
  localStorage.setItem(listKey(rollNo), JSON.stringify(interviews))
  changed()
}
const update = (rollNo: string, id: string, changes: Partial<Interview>) =>
  write(rollNo, read(rollNo).map((one) => (one.id === id ? { ...one, ...changes } : one)))

function show(id: string, now: UnderWay | null) {
  if (now) underWay.set(id, now)
  else underWay.delete(id)
  changed()
}
const isBusy = (id: string) => underWay.has(id) && !underWay.get(id)!.failure

const offerFor = (code: string): Failure['offer'] =>
  Object.hasOwn(INTERVIEW_ERRORS, code) ? INTERVIEW_ERRORS[code as InterviewErrorCode] : 'send again'
const failureOf = (error: unknown): Failure => ({
  message: (error as Error).message,
  offer: error instanceof ApiError ? offerFor(error.code) : 'send again',
})

const exchangesOf = (said: Said[]): InterviewSoFar['exchanges'] =>
  said.map(({ asked, hint, answer }) => ({ asked, hint, answer }))

function forget(rollNo: string, id: string) {
  localStorage.removeItem(draftKey(rollNo, id))
  underWay.delete(id)
  write(rollNo, read(rollNo).filter((one) => one.id !== id))
}

async function start(rollNo: string, input: InterviewStart, stop: AbortSignal): Promise<string> {
  const { interviewId, opening, questions } = await api.post<StartedInterview>('/interviews', input, stop)
  const fresh: Interview = {
    id: interviewId,
    ...input,
    questions,
    startedAt: Date.now(),
    said: [],
    now: { asked: opening, hint: null, question: 1, followUp: 0 },
    review: null,
  }
  // Rounds that were opened and left without a word.
  const isUntouched = (one: Interview) => one.now && !one.now.hint && !one.said.length && !draftOf(rollNo, one.id)
  write(rollNo, [fresh, ...read(rollNo).filter((one) => !isUntouched(one))])
  return interviewId
}

/** Sends what is in the box. It leaves the box only once the whole reply is here. */
async function answer(rollNo: string, id: string, onOver: () => void) {
  const mine = read(rollNo).find((one) => one.id === id)
  const text = draftOf(rollNo, id).trim()
  if (!mine?.now || !canBeSeen(text) || isBusy(id)) return
  const said = [...mine.said, { ...mine.now, answer: text }]
  let heard = ''
  let failure = CUT_OFF
  show(id, { step: 'turn', heard, failure: null })
  try {
    const input: InterviewSoFar = { exchanges: exchangesOf(said) }
    for await (const event of api.stream<InterviewEvent>(`/interviews/${id}/turns`, input, new AbortController().signal)) {
      if (event.type === 'text') {
        heard += event.text
        show(id, { step: 'turn', heard, failure: null })
      } else if (event.type === 'failed') {
        failure = { message: event.message, offer: offerFor(event.code) }
        break
      } else {
        localStorage.removeItem(draftKey(rollNo, id))
        underWay.delete(id)
        update(rollNo, id, { said, now: event.next && { asked: heard.trim(), hint: null, ...event.next } })
        if (event.next) return
        onOver()
        return void review(rollNo, id)
      }
    }
  } catch (error) {
    if (!(error instanceof ApiError && error.code === 'offline')) failure = failureOf(error)
  }
  show(id, { step: 'turn', heard: '', failure })
}

async function hint(rollNo: string, id: string) {
  const mine = read(rollNo).find((one) => one.id === id)
  if (!mine?.now || isBusy(id)) return
  show(id, { step: 'hint', heard: '', failure: null })
  try {
    const input: HintInput = { exchanges: exchangesOf(mine.said), asked: mine.now.asked }
    const reply = await api.post<HintReply>(`/interviews/${id}/hint`, input)
    underWay.delete(id)
    update(rollNo, id, { now: { ...mine.now, hint: reply.hint } })
  } catch (error) {
    show(id, { step: 'hint', heard: '', failure: failureOf(error) })
  }
}

async function review(rollNo: string, id: string) {
  const mine = read(rollNo).find((one) => one.id === id)
  if (!mine || isBusy(id)) return
  show(id, { step: 'review', heard: '', failure: null })
  try {
    const input: InterviewSoFar = { exchanges: exchangesOf(mine.said) }
    const written = await api.post<InterviewReview>(`/interviews/${id}/review`, input)
    underWay.delete(id)
    update(rollNo, id, { review: written })
    const old = read(rollNo).filter((one) => !one.now).slice(MAX_FINISHED)
    if (old.length) write(rollNo, read(rollNo).filter((one) => !old.some((o) => o.id === one.id)))
  } catch (error) {
    show(id, { step: 'review', heard: '', failure: failureOf(error) })
  }
}

/** Closes it to answers and asks for the review. With nothing answered there is nothing to keep. */
function end(rollNo: string, id: string) {
  if (!read(rollNo).find((one) => one.id === id)?.said.length) return forget(rollNo, id)
  localStorage.removeItem(draftKey(rollNo, id))
  underWay.delete(id)
  update(rollNo, id, { now: null })
  void review(rollNo, id)
}

/** The student's interviews in this browser, newest first. */
export function useInterviews() {
  const { rollNo } = useApp().profile
  const saved = useSyncExternalStore(subscribe, () => localStorage.getItem(listKey(rollNo)))
  return {
    interviews: useMemo(() => parse(saved), [saved]),
    /** Gives the new interview's id, or throws what the server said. */
    start: (input: InterviewStart, stop: AbortSignal) => start(rollNo, input, stop),
    forget: (id: string) => forget(rollNo, id),
  }
}

/** One interview: what the student has typed, what is going on, and what can be done. */
export function useInterview(id: string) {
  const { profile, logActivity } = useApp()
  const { rollNo } = profile
  const draft = useSyncExternalStore(subscribe, () => draftOf(rollNo, id))
  const now = useSyncExternalStore(subscribe, () => underWay.get(id) ?? null)
  return {
    draft,
    type(text: string) {
      localStorage.setItem(draftKey(rollNo, id), text)
      changed()
    },
    /** What is being waited for. */
    waiting: now && !now.failure ? now.step : null,
    heard: now?.heard ?? '',
    failure: now?.failure ?? null,
    /** What the failure is about. */
    failed: now?.failure ? now.step : null,
    answer: () => void answer(rollNo, id, () => logActivity('mock-interview')),
    hint: () => void hint(rollNo, id),
    review: () => void review(rollNo, id),
    end: () => end(rollNo, id),
  }
}

/** Whether there is an interviewer, and how many interviews are left. Asked each time a page shows it. */
export function useInterviewStatus() {
  const [status, setStatus] = useState<InterviewStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const leaving = new AbortController()
    api.get<InterviewStatus>('/interviews', leaving.signal).then(
      (fresh) => !leaving.signal.aborted && setStatus(fresh),
      (e: Error) => !leaving.signal.aborted && setError(e.message),
    )
    return () => leaving.abort()
  }, [attempt])

  return {
    /** Null until the server has answered. */
    status,
    /** Why the server didn't. */
    error,
    reload: () => {
      setError(null)
      setAttempt((n) => n + 1)
    },
  }
}
