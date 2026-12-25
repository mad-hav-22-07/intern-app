import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createAsker, type News, type Tabs } from './asker'

const SECOND = 1000
const MINUTE = 60 * SECOND

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

/** The tabs of one browser: one lock, and whatever one tells, the others hear. */
function browser() {
  const listeners: ((news: News<string>) => void)[] = []
  let queue = Promise.resolve<unknown>(undefined)
  let inside = 0
  return function tab(): Tabs<string> {
    let mine: (news: News<string>) => void
    return {
      async alone(job, wait) {
        if (inside && !wait) return undefined
        inside++
        const turn = queue.then(job).finally(() => inside--)
        queue = turn.catch(() => undefined)
        return turn
      },
      tell: (news) => listeners.forEach((listener) => listener !== mine && listener(news)),
      hear: (listener) => listeners.push((mine = listener)),
    }
  }
}

function open(tabs = browser()(), first: { hidden?: boolean; urgent?: boolean } = {}) {
  const state = { hidden: false, urgent: false, ...first }
  const ask = vi.fn(async () => 'reply')
  const onReply = vi.fn()
  const onFail = vi.fn()
  const asker = createAsker({ ask, onReply, onFail, isHidden: () => state.hidden, isUrgent: () => state.urgent, tabs })
  /** How often it asks from now on, while `each` happens every second. */
  const asksIn = async (ms: number, each?: () => void) => {
    const before = ask.mock.calls.length
    const step = each ? SECOND : ms
    for (let at = 0; at < ms; at += step) {
      each?.()
      await vi.advanceTimersByTimeAsync(step)
    }
    return ask.mock.calls.length - before
  }
  return { ...asker, state, ask, onReply, onFail, asksIn }
}

test('asks at once, then every 10 seconds while the student is using the page', async () => {
  const page = open()
  await vi.advanceTimersByTimeAsync(0)
  expect(page.onReply).toHaveBeenCalledWith('reply')
  expect(await page.asksIn(5 * MINUTE, page.sign)).toBe(30)
})

test('slows down when nobody touches the page, unless a challenge is about to change', async () => {
  const page = open()
  await page.asksIn(2 * MINUTE)
  expect(await page.asksIn(5 * MINUTE)).toBe(10)
  page.state.urgent = true
  await page.asksIn(MINUTE)
  expect(await page.asksIn(5 * MINUTE)).toBe(30)
})

test('is slower in a background tab, and asks at once when the student comes back to it', async () => {
  const page = open(undefined, { urgent: true })
  await page.asksIn(25 * SECOND, page.sign)
  page.state.hidden = true
  page.sign()
  await page.asksIn(MINUTE)
  expect(await page.asksIn(5 * MINUTE)).toBe(10)

  await page.asksIn(15 * SECOND)
  page.state.hidden = false
  page.sign()
  expect(await page.asksIn(SECOND)).toBe(1)
  expect(await page.asksIn(MINUTE)).toBe(6)
})

test('stops for a forgotten tab, even with a challenge waiting, and starts again with the first sign', async () => {
  for (const hidden of [false, true]) {
    const page = open(undefined, { hidden, urgent: true })
    await page.asksIn(29 * MINUTE)
    await page.asksIn(2 * MINUTE)
    expect(await page.asksIn(8 * 60 * MINUTE)).toBe(0)

    page.state.hidden = false
    page.sign()
    expect(await page.asksIn(SECOND)).toBe(1)
    expect(await page.asksIn(MINUTE)).toBe(6)
    page.stop()
  }
})

test('a laptop that wakes up after a night doesn’t ask until someone touches it', async () => {
  const page = open()
  await page.asksIn(SECOND)
  // The timer that was waiting when the lid closed fires as soon as it opens.
  vi.setSystemTime(Date.now() + 9 * 60 * MINUTE)
  expect(await page.asksIn(MINUTE)).toBe(0)
  page.sign()
  expect(await page.asksIn(SECOND)).toBe(1)
})

test('two tabs together ask no more than one, once both are open, and both get every reply', async () => {
  const tab = browser()
  const front = open(tab())
  const back = open(tab(), { hidden: true })
  await front.asksIn(5 * MINUTE, front.sign)
  expect(front.ask.mock.calls.length + back.ask.mock.calls.length).toBe(2 + 30)
  expect(back.onReply.mock.calls.length).toBe(front.onReply.mock.calls.length)
})

test('two windows side by side also ask no more than one', async () => {
  const tab = browser()
  const [left, right] = [open(tab()), open(tab())]
  await left.asksIn(5 * MINUTE, () => {
    left.sign()
    right.sign()
  })
  expect(left.ask.mock.calls.length + right.ask.mock.calls.length).toBe(2 + 30)
})

test('when the tab that was asking is closed, the other one takes over, and stops 30 minutes after the last sign in either', async () => {
  const tab = browser()
  const front = open(tab())
  const back = open(tab(), { hidden: true })
  await front.asksIn(40 * MINUTE, front.sign)
  front.stop()
  expect(await back.asksIn(25 * MINUTE)).toBe(50)
  await back.asksIn(6 * MINUTE)
  expect(await back.asksIn(60 * MINUTE)).toBe(0)
})

test('a laptop clock set back while the student is away or at work changes nothing for long', async () => {
  const away = open()
  await away.asksIn(41 * MINUTE)
  vi.setSystemTime(Date.now() - 60 * MINUTE)
  expect(await away.asksIn(5 * MINUTE, away.sign)).toBeGreaterThanOrEqual(30)
  away.stop()

  const page = open()
  await page.asksIn(MINUTE, page.sign)
  vi.setSystemTime(Date.now() - 90 * MINUTE)
  await page.asksIn(32 * MINUTE)
  expect(await page.asksIn(60 * MINUTE)).toBe(0)
})

test('a check of the clock never asks for a forgotten tab', async () => {
  const page = open()
  await page.asksIn(31 * MINUTE)
  page.recheck()
  expect(await page.asksIn(MINUTE)).toBe(0)
  page.sign()
  await page.asksIn(SECOND)
  page.recheck()
  expect(await page.asksIn(SECOND)).toBe(1)
})

test('when the very first question fails it says so, and asks again after 3 seconds', async () => {
  const page = open()
  page.ask.mockRejectedValueOnce(new Error('offline'))
  await vi.advanceTimersByTimeAsync(0)
  expect(page.onFail).toHaveBeenCalledOnce()
  expect(page.onReply).not.toHaveBeenCalled()
  await page.asksIn(3 * SECOND)
  expect(page.onReply).toHaveBeenCalledWith('reply')
})

test('a refresh gets a reply from after the change, not one that was already on its way', async () => {
  const page = open()
  await vi.advanceTimersByTimeAsync(0)
  let answer = (_: string) => {}
  page.ask.mockImplementation(() => new Promise<string>((resolve) => (answer = resolve)))
  await page.asksIn(10 * SECOND, page.sign)

  let isDone = false
  void page.refresh().then(() => (isDone = true))
  answer('from before')
  await vi.advanceTimersByTimeAsync(0)
  expect(isDone).toBe(false)
  answer('from after')
  await vi.advanceTimersByTimeAsync(0)
  expect(isDone).toBe(true)
  expect(page.onReply.mock.calls.map(([reply]) => reply)).toEqual(['reply', 'from after'])
})

test('a server that fails is asked less often, until it answers again', async () => {
  const page = open()
  await page.asksIn(SECOND)
  page.ask.mockRejectedValue(new Error('offline'))
  await page.asksIn(10 * SECOND, page.sign)
  expect(await page.asksIn(5 * MINUTE, page.sign)).toBe(10)
  page.ask.mockResolvedValue('reply')
  await page.asksIn(30 * SECOND, page.sign)
  expect(await page.asksIn(MINUTE, page.sign)).toBe(6)
})
