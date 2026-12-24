import { expect, test } from 'vitest'
import type { WriteUp } from '@/data/writeUps'
import { filterWriteUps, isOld, whenLabel } from './writeUpsView'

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
  page("One student's season", { roles: ['quant'], learn: 'Puzzles, then a market game.' }),
]
const titles = (filters: { role?: string; kind?: string; text?: string }) =>
  filterWriteUps(pages, { role: '', kind: '', text: '', ...filters }).map((w) => w.title)

test('no filter keeps every page', () => {
  expect(titles({})).toHaveLength(4)
})

test('role and kind narrow it together', () => {
  expect(titles({ role: 'aiml' })).toEqual(['Test rules'])
  expect(titles({ kind: 'guide' })).toEqual(['Test rules', 'Resume guide'])
  expect(titles({ kind: 'official' })).toEqual(['Test rules', 'Mock interview'])
  expect(titles({ kind: 'official', role: 'quant' })).toEqual(['Mock interview'])
})

test('a search looks in the title, the company and what it covers, and needs every word', () => {
  expect(titles({ text: 'AMAZON rules' })).toEqual(['Test rules'])
  expect(titles({ text: 'project' })).toEqual(['Resume guide'])
  expect(titles({ text: 'student’s puzzles' })).toEqual(["One student's season"])
  expect(titles({ text: 'amazon puzzles' })).toEqual([])
})

test('a page from 2023 or earlier is old, and one without a date says so', () => {
  expect([page('', { date: '2023-12' }), page('', { date: '2024-01' }), page('')].map(isOld)).toEqual([true, false, false])
  expect(whenLabel(page('', { date: '2024-07' }))).toBe('Jul 2024')
  expect(whenLabel(page(''))).toBe('Undated')
  expect(isOld(page('', { date: '2021' }))).toBe(true)
  expect(whenLabel(page('', { date: '2021' }))).toBe('2021')
})
