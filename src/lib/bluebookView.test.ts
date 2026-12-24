import type { Company } from '@shared/contracts/bluebook'
import { expect, test } from 'vitest'
import { cutoffLabel, filterCompanies, sortCompanies } from './bluebookView'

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
