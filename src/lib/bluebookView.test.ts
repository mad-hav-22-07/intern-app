import type { Company } from '@shared/contracts/bluebook'
import { expect, test } from 'vitest'
import { byCompany, cutoffLabel, filterCompanies, sortCompanies, splitNote, stipendLabel } from './bluebookView'

const entry = (id: string, fields: Partial<Company> = {}): Company => ({
  id,
  name: id,
  profile: 'sde',
  role: 'Intern',
  edition: '2025-26',
  depts: [],
  rounds: [],
  jd: '',
  feedback: [],
  ...fields,
})
const ids = (companies: Company[]) => companies.map((c) => c.id)
const none = { season: null, profile: null, branch: null, text: '' }

test.each([
  ['No CGPA cutoff', 'No cutoff'],
  ['No CGPA criteria specified', 'No cutoff'],
  ['No formal cutoff (8.0-8.5+ preferred)', 'No formal cutoff (8.0-8.5+ preferred)'],
  ['NA', null],
  ['Not mentioned', null],
  ['Not specified (8+ considered safe)', 'Not specified (8+ considered safe)'],
  [undefined, null],
])('cutoff printed as %j is shown as %j', (cgpaCutoff, shown) => {
  expect(cutoffLabel(entry('a', { cgpaCutoff }))).toBe(shown)
})

test('sorting puts entries without the number last in both directions', () => {
  const list = [
    entry('blank'),
    entry('low', { stipend: '₹90,000/month' }),
    entry('euros', { stipend: '€50,000' }),
    entry('high', { stipend: 'INR 1,25,000/month' }),
  ]
  expect(ids(sortCompanies(list, 'stipend', true))).toEqual(['high', 'low', 'blank', 'euros'])
  expect(ids(sortCompanies(list, 'stipend', false))).toEqual(['low', 'high', 'blank', 'euros'])
})

test('a branch filter keeps entries open to all branches', () => {
  const list = [entry('all', { allBranches: true }), entry('me', { depts: ['ME'] }), entry('cs', { depts: ['CS'] })]
  expect(ids(filterCompanies(list, { ...none, branch: 'ME' }))).toEqual(['all', 'me'])
})

test('the text filter reads names, roles and topics', () => {
  const list = [
    entry('Optiver'),
    entry('b', { role: 'Quant trader at optiver desk' }),
    entry('c', { prepareTopics: ['Optiver mental maths'] }),
    entry('d'),
  ]
  expect(ids(filterCompanies(list, { ...none, text: ' OPTIVER ' }))).toEqual(['Optiver', 'b', 'c'])
})

test.each([
  ['INR 3,99,000 (total duration)', '₹3,99,000', 'total duration'],
  ['₹1,50,000/month + one-time ₹50,000 relocation', '₹1,50,000 a month', '+ one-time ₹50,000 relocation'],
  ['₹5,00,000 (program total); flights provided separately', '₹5,00,000', '(program total); flights provided separately'],
  ['₹98,000/month (Bachelors), ₹1,21,300/month (Masters)', '₹98,000 a month (Bachelors), ₹1,21,300 a month (Masters)', ''],
  ['₹40,000/month', '₹40,000 a month', ''],
])('stipend %j is split into %j and %j', (stipend, value, note) => {
  expect(splitNote(stipendLabel(entry('a', { stipend }))!)).toEqual([value, note])
})

test('a stipend the book leaves out stays out', () => {
  expect(stipendLabel(entry('a', { stipend: 'Not specified' }))).toBeNull()
})

test('entries of one company stand together, newest season first', () => {
  const list = [
    entry('old', { name: 'Uber', edition: '2024-25' }),
    entry('wd', { name: '(Western Digital) WD' }),
    entry('new', { name: 'Uber', edition: 'IDDD 2026-27' }),
    entry('adobe', { name: 'Adobe' }),
  ]
  expect(ids(byCompany(list))).toEqual(['adobe', 'new', 'old', 'wd'])
})
