import { expect, test } from 'vitest'
import type { Competition } from '@/data/competitions'
import { googleCalendarUrl, toIcs } from './calendar'

const base: Competition = {
  id: 'x1',
  title: 'Cases, puzzles; and more',
  org: 'Consulting club',
  source: 'Unstop',
  roles: ['consult'],
  startsAt: '2027-01-04T23:59:00+05:30',
  durationMins: null,
  timeLabel: 'Registration closes',
  prize: null,
  team: null,
  tag: 'Case Comp',
  url: 'https://example.com/case',
}

test('a deadline becomes the half hour before it, in UTC', () => {
  const lines = toIcs([base]).split('\r\n')
  expect(lines).toContain('DTSTART:20270104T175900Z')
  expect(lines).toContain('DTEND:20270104T182900Z')
  expect(lines).toContain('SUMMARY:Cases\\, puzzles\\; and more: registration closes')
  expect(lines).toContain('DESCRIPTION:Consulting club\\nhttps://example.com/case')
})

test('a contest keeps its own start and length', () => {
  const contest = { ...base, title: 'Starters 272', startsAt: '2027-01-06T14:30:00.000Z', durationMins: 120 }
  expect(toIcs([contest])).toContain('DTSTART:20270106T143000Z\r\nDTEND:20270106T163000Z\r\nSUMMARY:Starters 272\r\n')
  expect(new URL(googleCalendarUrl(contest)).searchParams.get('dates')).toBe('20270106T143000Z/20270106T163000Z')
})

test('no line is longer than 75 bytes, and unfolding gives the text back', () => {
  const title = 'Marketing case with a very long name for ₹1,50,000 and an internship interview, open to every branch and year'
  const file = toIcs([{ ...base, title }])
  for (const line of file.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
  expect(file.replaceAll('\r\n ', '')).toContain(`SUMMARY:${title.replaceAll(',', '\\,')}: registration closes`)
})

test('the reminder an hour before a deadline counts from the deadline itself', () => {
  expect(toIcs([base])).toContain('TRIGGER;RELATED=END:-PT1H')
  expect(toIcs([{ ...base, durationMins: 120 }])).toContain('TRIGGER:-PT1H')
})
