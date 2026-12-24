import type { Company } from '@shared/contracts/bluebook'
import { expect, test } from 'vitest'
import { cutoffOf, hasRound, monthlyStipendOf, resourcesNamed, spread } from '@shared/bluebookInsights'

const entry = (fields: Partial<Company>): Company => ({
  id: 'x',
  name: 'X',
  profile: 'sde',
  role: 'Intern',
  edition: '2025-26',
  depts: [],
  rounds: [],
  jd: '',
  feedback: [],
  ...fields,
})

test.each([
  ['8.5', 8.5],
  ['7.0+ / 70% in UG', 7],
  ['> 6.0', 6],
  ['>= 8.00 just to sit the scholarship test', 8],
  ['Minimum 7.0 CGPA (~65%)', 7],
  ['7+ for CS, 8+ for other branches', 7],
  ['7.5 and above, no live/dead backlogs preferred', 7.5],
  ['NA', null],
  ['No CGPA cutoff', null],
  ['No formal cutoff (8.0-8.5+ preferred)', null],
  ['Not specified (8+ considered safe)', null],
  ['8+ preferred', null],
  ['8.5+ (expected)', null],
  ['~8 recommended (no strict cutoff)', null],
  ['9+ (informal, no official cutoff)', null],
  [undefined, null],
])('cutoff printed as %j reads as %j', (cgpaCutoff, expected) => {
  expect(cutoffOf(entry({ cgpaCutoff }))).toBe(expected)
})

test.each([
  ['₹1,25,000/month', 125000],
  ['INR 39,500/month + INR 40,000 lumpsum (food/travel/accommodation)', 39500],
  ['₹60,000–70,000/month', 60000],
  ['INR 5,00,000', null],
  ['€20,000/month + €10,000 sign-on bonus', null],
  ['₹25,00,000 total internship package (incl. travel and ₹18,000/month food allowance)', null],
  ['₹3,00,000 total for the internship + ₹20,000/month rental allowance', null],
  [undefined, null],
])('stipend printed as %j reads as %j a month', (stipend, expected) => {
  expect(monthlyStipendOf(entry({ stipend }))).toBe(expected)
})

test('a spread ignores entries without the number and counts the rest', () => {
  const entries = ['8', '7', undefined, '9', '7.5'].map((cgpaCutoff) => entry({ cgpaCutoff }))
  expect(spread(entries, cutoffOf)).toEqual({ median: 7.75, low: 7, high: 9, count: 4 })
  expect(spread([entry({})], cutoffOf)).toBeNull()
})

test('"no test, no GD" counts as neither', () => {
  const c = entry({ rounds: ['Resume shortlist only (no test, no GD)', 'HR round'] })
  expect([hasRound(c, 'test'), hasRound(c, 'discussion')]).toEqual([false, false])
  expect(hasRound(entry({ rounds: ['GD', 'Online test'] }), 'discussion')).toBe(true)
})

test('a resource is counted once per entry', () => {
  const entries = [entry({ prepareTopics: ['LeetCode easy', 'LeetCode hard'] }), entry({ prepareTopics: ['leetcode'] })]
  expect(resourcesNamed(entries)).toEqual([{ name: 'LeetCode', count: 2 }])
})
