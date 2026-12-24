import { expect, test } from 'vitest'
import { weekLabel } from './competitions'

/** A Friday. */
const now = new Date('2026-12-25T12:00:00+05:30')

test.each([
  ['2026-12-25T18:00:00+05:30', 'This week'],
  ['2026-12-27T23:59:00+05:30', 'This week'],
  // Already Monday in India, still Sunday in London.
  ['2026-12-28T00:30:00+05:30', 'Next week'],
  ['2027-01-03T23:59:00+05:30', 'Next week'],
  ['2027-01-04T09:00:00+05:30', 'Later in January'],
  ['2027-02-01T09:00:00+05:30', 'February 2027'],
  // A long contest that has begun.
  ['2026-12-01T09:00:00+05:30', 'This week'],
])('%s is under %s', (date, label) => {
  expect(weekLabel(date, now)).toBe(label)
})
