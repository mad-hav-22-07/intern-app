import { expect, test } from 'vitest'
import { bestStreak, currentStreak } from '@shared/streak'
import { indiaDay } from '../src/day'

test('today can still be empty without losing the streak', () => {
  expect(currentStreak(['2026-12-22', '2026-12-23'], '2026-12-24')).toBe(2)
  expect(currentStreak(['2026-12-22', '2026-12-23', '2026-12-24'], '2026-12-24')).toBe(3)
})

test('a missed day resets it', () => {
  expect(currentStreak(['2026-12-21', '2026-12-22'], '2026-12-24')).toBe(0)
})

test('the best run can be in the past and cross a year end', () => {
  expect(bestStreak(['2026-12-31', '2027-01-01', '2027-01-02', '2027-02-10'])).toBe(3)
  expect(bestStreak([])).toBe(0)
})

test('the day changes at midnight in India, not in UTC', () => {
  expect(indiaDay(new Date('2026-12-24T18:29:59Z'))).toBe('2026-12-24')
  expect(indiaDay(new Date('2026-12-24T18:30:00Z'))).toBe('2026-12-25')
})
