import { expect, test } from 'vitest'
import type { WriteUp } from '@/data/writeUps'
import { filterWriteUps, isOld, partOf, whenLabel, yearLabel } from './writeUpsView'

const page = (title: string, rest: Partial<WriteUp> = {}): WriteUp => ({
  title,
  url: `https://example.com/${title}`,
  source: 'A site',
  kind: 'experience',
  companies: [],
  roles: ['sde'],
  learn: '',
  ...rest,
})
const pages = [
  page('Test rules', { kind: 'guide', official: true, companies: ['Amazon'], roles: ['sde', 'aiml'] }),
  page('Mock interview', { kind: 'video', official: true, companies: ['Jane Street (Software)'], roles: ['quant'] }),
  page('Resume guide', { kind: 'guide', learn: 'How to write a project line.' }),
  page('One student’s season', { roles: ['quant'], learn: 'Puzzles, then a market game.' }),
]
const titles = (filters: { role?: string; text?: string }) =>
  filterWriteUps(pages, { role: '', text: '', ...filters }).map((w) => w.title)

test('no filter keeps every page', () => {
  expect(titles({})).toHaveLength(4)
})

test('a role narrows it', () => {
  expect(titles({ role: 'aiml' })).toEqual(['Test rules'])
  expect(titles({ role: 'quant' })).toEqual(['Mock interview', 'One student’s season'])
})

test('what a company published is one part, whatever its kind', () => {
  expect(pages.map(partOf)).toEqual(['official', 'official', 'guide', 'experience'])
})

test('pages are under their year, except old and undated ones', () => {
  expect([page('', { date: '2026-05' }), page('', { date: '2025' }), page('')].map(yearLabel)).toEqual(['2026', '2025', 'Undated'])
  expect(yearLabel(page('', { date: '2021-01' }))).toMatch(/^2023 and earlier/)
})

test('a search looks in the title, the company and what it covers, and needs every word', () => {
  expect(titles({ text: 'AMAZON rules' })).toEqual(['Test rules'])
  expect(titles({ text: 'project' })).toEqual(['Resume guide'])
  expect(titles({ text: 'student’s puzzles' })).toEqual(['One student’s season'])
  expect(titles({ text: 'amazon puzzles' })).toEqual([])
})

test('a page from 2023 or earlier is old, and one without a date says so', () => {
  expect([page('', { date: '2023-12' }), page('', { date: '2024-01' }), page('')].map(isOld)).toEqual([true, false, false])
  expect(whenLabel(page('', { date: '2024-07' }))).toBe('Jul 2024')
  expect(whenLabel(page(''))).toBe('Undated')
  expect(isOld(page('', { date: '2021' }))).toBe(true)
  expect(whenLabel(page('', { date: '2021' }))).toBe('2021')
})
