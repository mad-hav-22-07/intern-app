import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import {
  MAX_TURN,
  MAX_TURNS,
  type AssistantEvent,
  type AssistantInput,
  type AssistantStatus,
  type ChatTurn,
} from '@shared/contracts/assistant'
import { useApp } from '@/context/AppContext'
import { ApiError, api } from '@/lib/api'
import { beforeReload } from '@/lib/missingFile'

export type Exchange = {
  question: string
  /** What has arrived of the reply so far. */
  reply: string
  /** What it is looking up right now, such as "Reading the Optiver entries". Null while it writes and once it's over. */
  doing: string | null
  /** Why the reply isn't finished, and what to do. */
  problem: string | null
  /** False if sending the same question again can't help. */
  canRetry: boolean
}
type Chat = { exchanges: Exchange[]; questionsLeft: number | null; stop: AbortController | null }
/** What the chat is about, besides the question. */
export type Subject = Pick<AssistantInput, 'role' | 'companyId'>

const EMPTY: Chat = { exchanges: [], questionsLeft: null, stop: null }
export const STOPPED = 'You stopped this reply.'
const CUT_OFF = 'The connection dropped before the reply was finished. Send your question again.'

/** Refusals that stay the same however often a question is sent. */
const FINAL = ['assistant_off', 'assistant_broken', 'daily_limit']

/** Where the chats are while the site reloads by itself, which the student didn't ask for. Their own reload clears them. */
const KEPT = 'ipd.chats'
/** Kept while the tab is open and nowhere else, so visiting another page loses nothing. By roll number, for a shared laptop. */
const chats = new Map<string, Chat>(JSON.parse(sessionStorage.getItem(KEPT) ?? '[]'))
sessionStorage.removeItem(KEPT)
beforeReload(() => chats.size && sessionStorage.setItem(KEPT, JSON.stringify([...chats])))
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
function save(rollNo: string, chat: Chat) {
  chats.set(rollNo, chat)
  for (const listener of listeners) listener()
}

/** A reply that failed is left out, along with its question. One the student stopped is not. */
const historyOf = (exchanges: Exchange[]): ChatTurn[] =>
  exchanges
    .filter((e) => e.reply && (!e.problem || e.problem === STOPPED))
    .flatMap((e): ChatTurn[] => [
      { from: 'student', text: e.question },
      { from: 'assistant', text: e.reply.slice(0, MAX_TURN) },
    ])
    .slice(-MAX_TURNS)

async function ask(rollNo: string, question: string, subject: Subject) {
  const before = chats.get(rollNo) ?? EMPTY
  if (before.stop) return
  const stop = new AbortController()
  let left: number | null = null
  let exchange: Exchange = { question, reply: '', doing: 'Thinking', problem: null, canRetry: true }
  const show = (changes: Partial<Exchange>, over = false) => {
    // The chat was cleared meanwhile.
    if (stop.signal.aborted && chats.get(rollNo)?.stop !== stop) return
    exchange = { ...exchange, ...changes }
    const questionsLeft = left ?? chats.get(rollNo)?.questionsLeft ?? null
    save(rollNo, { exchanges: [...before.exchanges, exchange], questionsLeft, stop: over ? null : stop })
  }
  show({})

  let problem: string | null = CUT_OFF
  let canRetry = true
  try {
    const input: AssistantInput = { question, history: historyOf(before.exchanges), ...subject }
    for await (const event of api.stream<AssistantEvent>('/assistant', input, stop.signal)) {
      if (event.type === 'doing') show({ doing: event.text })
      else if (event.type === 'text') show({ reply: exchange.reply + event.text, doing: null })
      else {
        left = event.questionsLeftToday
        problem = event.type === 'failed' ? event.message : null
        if (event.type === 'failed') canRetry = event.canRetry
      }
    }
  } catch (error) {
    problem = stop.signal.aborted ? STOPPED : (error as Error).message
    canRetry = !(error instanceof ApiError && FINAL.includes(error.code))
  }
  show({ doing: null, problem, canRetry }, true)
  // A stopped question still counts, and its reply never got to say how many are left. If this fails, the next one says.
  if (stop.signal.aborted) await loadStatus(rollNo).catch(() => undefined)
}

async function loadStatus(rollNo: string, stop?: AbortSignal): Promise<AssistantStatus> {
  const status = await api.get<AssistantStatus>('/assistant', stop)
  save(rollNo, { ...(chats.get(rollNo) ?? EMPTY), questionsLeft: status.questionsLeftToday })
  return status
}

/** Everything the page needs: whether the assistant is on, the chat so far, and what can be done with it. */
export function useAssistant() {
  const { rollNo } = useApp().profile
  const chat = useSyncExternalStore(subscribe, () => chats.get(rollNo) ?? EMPTY)
  const [on, setOn] = useState<boolean | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const leaving = new AbortController()
    loadStatus(rollNo, leaving.signal).then(
      (status) => !leaving.signal.aborted && setOn(status.on),
      (e: Error) => !leaving.signal.aborted && setError(e.message),
    )
    return () => leaving.abort()
  }, [rollNo, attempt])

  return {
    /** Null until the server has answered. */
    on,
    /** Why the server didn't. */
    error,
    retry: () => {
      setError(null)
      setAttempt((n) => n + 1)
    },
    exchanges: chat.exchanges,
    replying: chat.stop !== null,
    questionsLeft: chat.questionsLeft,
    ask: useCallback((question: string, subject: Subject) => void ask(rollNo, question, subject), [rollNo]),
    stop: () => chat.stop?.abort(),
    clear: () => {
      save(rollNo, { ...EMPTY, questionsLeft: chat.questionsLeft })
      chat.stop?.abort()
    },
  }
}
