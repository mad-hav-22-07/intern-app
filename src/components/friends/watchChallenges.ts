import type { Challenge, ChallengeUpdates } from '@shared/contracts/friends'
import { roundKey } from '@/components/exam/unsent'
import { api } from '@/lib/api'
import { createAsker } from '@/lib/asker'
import { joinTabs } from '@/lib/tabs'
import { stageOf } from './challengeState'
import { needsStudent, noticesOf, rememberOld, unseen, type Notice } from './notices'

const SIGNS = ['pointermove', 'pointerdown', 'keydown', 'wheel']
const SOON_MS = 5 * 60_000
/** The longest a browser's timer can wait. */
const MAX_WAIT_MS = 2 ** 31 - 1

type Reply = {
  /** Add this to the laptop's clock to get the server's. */
  offset: number
  /** Those that can still change or ended in about the last day, latest start first. */
  challenges: Challenge[]
  friendRequests: number
}

export type Live = Reply & {
  /** What there is to tell the student now, most pressing first. */
  notices: Notice[]
  /** How many need an answer or can be started. */
  waiting: number
  /** Some notice has never been on the page in this browser. */
  hasNew: boolean
}

/** How far the laptop's clock may drift from its stopwatch, which nobody can set. */
const MAX_DRIFT_MS = 2000
const drift = () => Date.now() - performance.now()

/** Publishes the student's challenges on every reply, and when one starts or closes. */
export function watchChallenges(
  { id, rollNo }: { id: string; rollNo: string },
  publish: (live: Live) => void,
  onFail: (error: unknown) => void,
) {
  let latest: Reply = { offset: 0, challenges: [], friendRequests: 0 }
  let hasReply = false
  let lastDrift = drift()
  let timer: ReturnType<typeof setTimeout> | undefined

  function update() {
    const { offset, challenges } = latest
    const now = Date.now() + offset
    const notices = noticesOf(challenges, now, (id) => localStorage.getItem(roundKey(rollNo, id)) !== null)
    rememberOld(rollNo, notices)
    publish({
      ...latest,
      notices,
      waiting: notices.filter(needsStudent).length,
      hasNew: unseen(rollNo, 'shown', notices).length > 0,
    })

    const changes = challenges.flatMap((c) => [c.startsAt, c.closesAt]).map((time) => (time ? Date.parse(time) : 0))
    // A little late, because a timer can fire a little early.
    const wait = Math.min(...changes.filter((time) => time > now)) - now + 50
    clearTimeout(timer)
    if (wait < MAX_WAIT_MS) timer = setTimeout(update, wait)
  }

  let leaving = new AbortController()
  const tabs = joinTabs<Reply>(`ipd.challenges.${id}`)
  const { sign, refresh, recheck, stop } = createAsker<Reply>({
    async ask() {
      leaving = new AbortController()
      const { now, ...rest } = await api.get<ChallengeUpdates>('/friends/challenges/updates', leaving.signal, true)
      return { offset: Date.parse(now) - Date.now(), ...rest }
    },
    onReply({ offset, ...rest }) {
      // Every reply was on its way for a moment, so the largest offset is the closest one.
      const isSameClock = hasReply && Math.abs(offset - latest.offset) < 2000
      latest = { offset: isSameClock ? Math.max(offset, latest.offset) : offset, ...rest }
      hasReply = true
      update()
    },
    onFail,
    isHidden: () => document.hidden,
    isUrgent() {
      const now = Date.now() + latest.offset
      return latest.challenges.some((c) => {
        const stage = stageOf(c, now)
        return stage === 'answer' || stage === 'sent' || (stage === 'upcoming' && Date.parse(c.startsAt!) - now < SOON_MS)
      })
    },
    tabs,
  })

  for (const event of SIGNS) window.addEventListener(event, sign, { capture: true, passive: true })
  window.addEventListener('focus', sign)
  document.addEventListener('visibilitychange', sign)

  return {
    refresh,
    /** Shows what the server answered to a change, without asking again. */
    put(challenge: Challenge) {
      latest = { ...latest, challenges: latest.challenges.map((c) => (c.id === challenge.id ? challenge : c)) }
      update()
    },
    /** Asks for the server's time again if the laptop's clock was changed, or the laptop has slept. */
    checkClock() {
      if (Math.abs(drift() - lastDrift) < MAX_DRIFT_MS) return
      lastDrift = drift()
      recheck()
    },
    stop() {
      stop()
      leaving.abort()
      clearTimeout(timer)
      tabs.leave()
      for (const event of SIGNS) window.removeEventListener(event, sign, { capture: true })
      window.removeEventListener('focus', sign)
      document.removeEventListener('visibilitychange', sign)
    },
  }
}
