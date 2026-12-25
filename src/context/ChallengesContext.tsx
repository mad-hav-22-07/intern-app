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
import { api } from '@/lib/api'
import { useApp } from './AppContext'

/** Loaded once there is something to show. Naming a paper needs every coding problem's data. */
const ChallengeNotices = lazy(() =>
  // Without it, as when a new version went live since the page loaded, the count in the sidebar still works.
  import('@/components/friends/ChallengeNotices').catch(() => ({ default: () => null })),
)

type Ctx = Omit<Live, 'hasNew' | 'challenges'> & {
  /** Undefined until the first reply. */
  challenges: Challenge[] | undefined
  /** After accepting one that starts at once, goes to its start page. Rejects with the server's message. */
  answer: (challenge: Challenge, verb: 'accept' | 'decline') => Promise<void>
  /** Asks the server now. Call it after sending or finishing a challenge. */
  refresh: () => Promise<void>
}

const ChallengesCtx = createContext<Ctx | null>(null)

/**
 * The student's challenges, asked for on one timer for the whole site. Everything that shows them reads this.
 * The timer loads after the page does, to keep the first download small.
 */
export function ChallengesProvider({ children }: { children: ReactNode }) {
  const { id, rollNo } = useApp().profile
  const navigate = useNavigate()
  const [live, setLive] = useState<Live | null>(null)
  const [said, say] = useState('')
  const watch = useRef<ReturnType<typeof watchChallenges> | null>(null)
  const hadNew = useRef(false)
  hadNew.current ||= live?.hasNew ?? false

  useEffect(() => {
    let isOpen = true
    void import('@/components/friends/watchChallenges').then((module) => {
      if (isOpen) watch.current = module.watchChallenges({ id, rollNo }, setLive)
    })
    return () => {
      isOpen = false
      watch.current?.stop()
      watch.current = null
    }
  }, [id, rollNo])

  const refresh = useCallback(async () => watch.current?.refresh(), [])

  const answer = useCallback(
    async (challenge: Challenge, verb: 'accept' | 'decline') => {
      try {
        const { startsInMins } = await api.post<Challenge>(`/friends/challenges/${challenge.id}/${verb}`)
        await refresh()
        if (verb === 'accept' && startsInMins === 0) {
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

  const { offset = 0, notices = [], waiting = 0, challenges } = live ?? {}
  return (
    <ChallengesCtx.Provider value={{ challenges, offset, notices, waiting, answer, refresh }}>
      {children}
      {/* A screen reader only reads what changes inside something that was there before. */}
      <p role="status" className="sr-only">{said}</p>
      {hadNew.current && (
        <Suspense fallback={null}>
          <ChallengeNotices say={say} />
        </Suspense>
      )}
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
  const { offset } = useChallenges()
  const [, tick] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const plan = () => {
      timer = setTimeout(() => {
        tick()
        plan()
      }, 1000 - ((Date.now() + offset) % 1000))
    }
    plan()
    return () => clearTimeout(timer)
  }, [offset])
  return Date.now() + offset
}
