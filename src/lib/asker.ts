const FAST_MS = 10_000
/** In a background tab, with nobody at the page, or after a failure. */
const SLOW_MS = 30_000
const IN_USE_MS = 60_000
/** The live database sleeps after 5 minutes without questions. A forgotten tab must let it. */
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
  isHidden,
  isUrgent,
  tabs,
}: {
  ask: () => Promise<T>
  onReply: (reply: T) => void
  isHidden: () => boolean
  /** Whether something may change at any moment, so that it shouldn't slow down in a tab on screen. */
  isUrgent: () => boolean
  tabs: Tabs<T>
}) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let asking: Promise<void> | null = null
  let stopped = false
  let failed = false
  let outdated = false
  let wasHidden = isHidden()
  let lastAsk = Date.now()
  let lastSign = Date.now()

  const isForgotten = () => Date.now() - lastSign >= GIVE_UP_MS

  function plan() {
    clearTimeout(timer)
    wasHidden = isHidden()
    if (stopped || asking || isForgotten()) return
    const inUse = Date.now() - lastSign < IN_USE_MS
    const every = !wasHidden && !failed && (inUse || isUrgent()) ? FAST_MS : SLOW_MS
    // A laptop's clock can be set back, so never more than one turn.
    const wait = Math.min(every, Math.max(0, lastAsk + every - Date.now()))
    // After the laptop has slept, a timer fires long after its time.
    timer = setTimeout(() => !isForgotten() && void start(false), wait)
  }

  async function run(wait: boolean) {
    do {
      const patient = wait || outdated
      outdated = false
      try {
        const reply = await tabs.alone(ask, patient)
        failed = false
        if (reply === undefined || outdated || stopped) continue
        onReply(reply)
        tabs.tell({ reply, lastSign })
      } catch {
        failed = true
      }
    } while (outdated && !stopped)
    lastAsk = Date.now()
    asking = null
    plan()
  }

  function start(wait: boolean) {
    clearTimeout(timer)
    return (asking ??= run(wait))
  }

  tabs.hear((news) => {
    if (stopped) return
    lastAsk = Date.now()
    lastSign = Math.max(lastSign, news.lastSign)
    failed = false
    onReply(news.reply)
    plan()
  })
  // Not skipped like the others: the tab that is at it may be closing.
  void start(true)

  return {
    /** The student moved, typed, clicked, or changed tabs. */
    sign() {
      const wasInUse = Date.now() - lastSign < IN_USE_MS
      lastSign = Date.now()
      if (!wasInUse || isHidden() !== wasHidden) plan()
    },
    /** After a change: resolves once a reply from after this moment has arrived, or failed to. */
    refresh() {
      outdated = asking !== null
      return start(true)
    },
    stop() {
      stopped = true
      clearTimeout(timer)
    },
  }
}
