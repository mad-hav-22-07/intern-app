const FAST_MS = 10_000
/** In a background tab, with nobody at the page, or after a failure. */
const SLOW_MS = 30_000
/** When the very first question fails there is nothing to show, so the second one comes sooner. */
const RETRY_MS = 3_000
const IN_USE_MS = 60_000
/** The live database only goes to sleep some minutes after the last question. A forgotten tab must let it. */
export const GIVE_UP_MS = 30 * 60_000

/** How the open tabs of one student work together. `lib/tabs.ts` has the real one. */
export type Tabs<T> = {
  /** Runs `job` while no other tab does. Without `wait`, it is skipped if one is at it already. */
  alone: (job: () => Promise<T>, wait: boolean) => Promise<T | undefined>
  tell: (news: News<T>) => void
  hear: (listener: (news: News<T>) => void) => void
}
export type News<T> = { reply: T; lastSign: number }

/**
 * Asks the server the same thing over and over, as seldom as it can. A tab that hears a reply from another
 * counts it as its own, so several tabs together ask no more than one.
 */
export function createAsker<T>({
  ask,
  onReply,
  onFail,
  isHidden,
  isUrgent,
  tabs,
}: {
  ask: () => Promise<T>
  onReply: (reply: T) => void
  onFail: (error: unknown) => void
  isHidden: () => boolean
  /** Whether something may change at any moment, so that it shouldn't slow down in a tab on screen. */
  isUrgent: () => boolean
  tabs: Tabs<T>
}) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let asking: Promise<void> | null = null
  let stopped = false
  let hasReply = false
  /** Failures in a row. */
  let fails = 0
  let outdated = false
  let wasHidden = isHidden()
  let lastAsk = Date.now()
  let lastSign = Date.now()

  /** How long the student has been away. */
  function idleMs() {
    // The laptop's clock was set back since. Left alone, that would count as being here until it catches up.
    lastSign = Math.min(lastSign, Date.now())
    return Date.now() - lastSign
  }
  const isForgotten = () => idleMs() >= GIVE_UP_MS

  function rest() {
    clearTimeout(timer)
    timer = undefined
  }

  function plan() {
    rest()
    wasHidden = isHidden()
    if (stopped || asking || isForgotten()) return
    const inUse = idleMs() < IN_USE_MS
    const usual = !wasHidden && !fails && (inUse || isUrgent()) ? FAST_MS : SLOW_MS
    const every = fails === 1 && !hasReply ? RETRY_MS : usual
    // A laptop's clock can be set back, so never more than one turn.
    const wait = Math.min(every, Math.max(0, lastAsk + every - Date.now()))
    // After the laptop has slept, a timer fires long after its time.
    timer = setTimeout(() => {
      timer = undefined
      if (!isForgotten()) void start(false)
    }, wait)
  }

  async function run(wait: boolean) {
    do {
      const patient = wait || outdated
      outdated = false
      try {
        const reply = await tabs.alone(ask, patient)
        fails = 0
        if (reply === undefined || outdated || stopped) continue
        hasReply = true
        onReply(reply)
        tabs.tell({ reply, lastSign })
      } catch (error) {
        fails++
        if (!stopped) onFail(error)
      }
    } while (outdated && !stopped)
    lastAsk = Date.now()
    asking = null
    plan()
  }

  function start(wait: boolean) {
    rest()
    return (asking ??= run(wait))
  }

  function refresh() {
    outdated = asking !== null
    return start(true)
  }

  tabs.hear((news) => {
    if (stopped) return
    lastAsk = Date.now()
    lastSign = Math.max(lastSign, news.lastSign)
    fails = 0
    hasReply = true
    onReply(news.reply)
    plan()
  })
  // Not skipped like the others: the tab that is at it may be closing.
  void start(true)

  return {
    /** The student moved, typed, clicked, or changed tabs. */
    sign() {
      const wasInUse = idleMs() < IN_USE_MS
      lastSign = Date.now()
      if (!timer || !wasInUse || isHidden() !== wasHidden) plan()
    },
    /** After a change: resolves once a reply from after this moment has arrived, or failed to. */
    refresh,
    /** The same for a page that may have been left alone, where nobody needs the answer. */
    recheck() {
      if (!isForgotten()) void refresh()
    },
    stop() {
      stopped = true
      rest()
    },
  }
}
