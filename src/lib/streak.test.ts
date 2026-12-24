import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { dailyFor, msUntilTomorrow, solveKey } from './daily'
import { heatmap, heatmapWeeks, streakStats, todayKey } from './streak'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T18:29:59Z') })
})
afterEach(() => vi.useRealTimers())

test('today rolls over at midnight in India, whatever timezone the laptop is in', () => {
  expect(todayKey()).toBe('2026-12-24')
  expect(msUntilTomorrow()).toBe(1000)
  const [key, question] = [solveKey('sde'), dailyFor('sde')]

  vi.setSystemTime(new Date('2026-12-24T18:30:00Z'))
  expect(todayKey()).toBe('2026-12-25')
  expect(msUntilTomorrow()).toBe(24 * 3600 * 1000)
  expect(solveKey('sde')).not.toBe(key)
  expect(dailyFor('sde')).not.toBe(question)
})

test('a day whose ticks were all taken back is not an active day', () => {
  const stats = streakStats({ '2026-12-22': 2, '2026-12-23': 0, '2026-12-24': 1 }, '2026-12-24')
  expect(stats).toEqual({ current: 1, best: 1, todayCount: 1, activeDays: 2, totalLogged: 3 })
  expect(streakStats({}, '2026-12-24').current).toBe(0)
})

test('the heatmaps end on the right day', () => {
  const activity = { '2026-12-24': 4 }
  const days = heatmap(activity, 14)
  expect(days[0].key).toBe('2026-12-11')
  expect(days[13]).toMatchObject({ key: '2026-12-24', count: 4, future: false })
  expect(days[13].date.getDate()).toBe(24)

  // 24 December 2026 is a Thursday.
  const weeks = heatmapWeeks(activity, 3)
  expect(weeks[2].map((c) => c.future)).toEqual([false, false, false, false, true, true, true])
  expect(weeks[2][0].key).toBe('2026-12-21')
  expect(weeks[0][0].key).toBe('2026-12-07')
})
