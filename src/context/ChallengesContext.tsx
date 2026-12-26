import {
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useNavigate } from 'react-router-dom'
import type { Challenge } from '@shared/contracts/friends'
import type { Live, watchChallenges } from '@/components/friends/watchChallenges'
import { api, ApiError } from '@/lib/api'
import { loadPart } from '@/lib/missingFile'
import { hasUnsaved } from '@/lib/unsaved'
import { useApp } from './AppContext'

/** Loaded once there is something to show. Naming a paper needs every coding problem's data. */
const ChallengeNotices = lazy(() =>
  // Without it, as when a new version went live since the page loaded, the count in the sidebar still works.
  loadPart(() => import('@/components/friends/ChallengeNotices')).catch(() => ({ default: () => null })),
)

type Ctx = Omit<Live, 'hasNew' | 'challenges'> & {
  /** Undefined until the first reply. */
  challenges: Challenge[] | undefined
  /** Why there has been no reply yet. */
  error: string | null
  /**
   * After accepting one that starts at once, goes to its start page, unless the student would lose something they
   * wrote. Rejects with the server's message.
   */
  answer: (challenge: Challenge, verb: 'accept' | 'decline') => Promise<void>
  /** Asks the server now. Call it after sending or finishing a challenge. */
  refresh: () => Promise<void>
  /** Call it while showing a countdown. */
  checkClock: () => void
  /** Where the popup goes in the order of the page, if not first. */
  popupSlot: HTMLElement | null
  setPopupSlot: (slot: HTMLElement | null) => void
}

const ChallengesCtx = createContext<Ctx | null>(null)

/**
 * The student's challenges, asked for on one timer for the whole site. Everything that shows them reads this.
 * The timer loads after the page does, to keep the first download small.
 */
export function ChallengesProvider({ children }: { children: ReactNode }) {
  const { profile, signOut } = useApp()
  const { id, rollNo } = profile
  const navigate = useNavigate()
  const [live, setLive] = useState<Live | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [popupSlot, setPopupSlot] = useState<HTMLElement | null>(null)
  const [said, say] = useState('')
  const [attempt, askAgain] = useReducer((n: number) => n + 1, 0)
  const watch = useRef<ReturnType<typeof watchChallenges> | null>(null)
  const hadNew = useRef(false)
  hadNew.current ||= live?.hasNew ?? false

  useEffect(() => {
    let isOpen = true
    const onFail = (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) signOut()
      else setFailure((error as Error).message)
    }
    void loadPart(() => import('@/components/friends/watchChallenges')).then(
      (module) => {
        if (isOpen) watch.current = module.watchChallenges({ id, rollNo }, setLive, onFail)
      },
      () => isOpen && setFailure('Your challenges didn’t load. Try again, or reload the page.'),
    )
    return () => {
      isOpen = false
      watch.current?.stop()
      watch.current = null
    }
  }, [id, rollNo, signOut, attempt])

  const refresh = useCallback(async () => {
    setFailure(null)
    if (watch.current) await watch.current.refresh()
    else askAgain()
  }, [])
  const checkClock = useCallback(() => watch.current?.checkClock(), [])

  const answer = useCallback(
    async (challenge: Challenge, verb: 'accept' | 'decline') => {
      try {
        const answered = await api.post<Challenge>(`/friends/challenges/${challenge.id}/${verb}`)
        watch.current?.put(answered)
        void refresh()
        if (verb === 'accept' && answered.startsInMins === 0 && !hasUnsaved()) {
          const startPage = `/mock-exam?challenge=${challenge.id}`
          await navigate(startPage, { replace: location.pathname + location.search === startPage })
        }
      } catch (error) {
        // A refusal usually means that what is on screen is out of date.
        void refresh()
        throw error
      }
    },
    [navigate, refresh],
  )

  const { offset = 0, notices = [], waiting = 0, friendRequests = 0, challenges } = live ?? {}
  const error = live ? null : failure
  return (
    <ChallengesCtx.Provider
      value={{ challenges, error, offset, notices, waiting, friendRequests, answer, refresh, checkClock, popupSlot, setPopupSlot }}
    >
      {/* A screen reader only reads what changes inside something that was there before. */}
      <p role="status" className="sr-only">{said}</p>
      {hadNew.current && (
        <Suspense fallback={null}>
          <ChallengeNotices say={say} />
        </Suspense>
      )}
      {children}
    </ChallengesCtx.Provider>
  )
}

export function useChallenges() {
  const ctx = useContext(ChallengesCtx)
  if (!ctx) throw new Error('useChallenges must be used inside ChallengesProvider')
  return ctx
}

/**
 * The server's time, every second. A laptop's own clock can be minutes out. It ticks on the server's whole
 * seconds, so that two countdowns on a page, or on two laptops, change together.
 */
export function useNow() {
  const { offset, checkClock } = useChallenges()
  const [, tick] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const plan = () => {
      timer = setTimeout(() => {
        checkClock()
        tick()
        plan()
      }, 1000 - ((Date.now() + offset) % 1000))
    }
    plan()
    return () => clearTimeout(timer)
  }, [offset, checkClock])
  return Date.now() + offset
}
