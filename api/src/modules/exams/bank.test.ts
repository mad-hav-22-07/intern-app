import { expect, test } from 'vitest'
import { bank, readBank } from './bank'

const good = {
  id: 'cs-001',
  topic: 'Heaps',
  difficulty: 'easy',
  text: 'How long does it take to build a heap from n items?',
  options: ['O(n)', 'O(n log n)', 'O(log n)', 'O(n²)'],
  answer: 0,
  explain: 'Sifting down from the middle costs O(n) in total.',
}
const empty = Object.fromEntries(Object.keys(bank).map((section) => [section, []])) as unknown as typeof bank

test('a good question loads', () => {
  expect(readBank({ ...empty, cs: [good] }).cs).toEqual([good])
})

test.each([
  ['three options', { options: ['1', '2', '3'] }],
  ['the same option twice', { options: ['1', '2', '3', '3'] }],
  ['an answer that is not an option', { answer: 4 }],
  ['no explanation', { explain: ' ' }],
  ['an unknown difficulty', { difficulty: 'tricky' }],
  ['a field we do not know', { answr: 1 }],
  ['an option that depends on the order', { options: ['1', '2', '3', 'None of the above'] }],
  ['an explanation that depends on the order', { explain: 'Option B forgets the halving.' }],
])('a question with %s is refused, naming its file', (_, change) => {
  expect(() => readBank({ ...empty, cs: [{ ...good, ...change }] })).toThrow('questions/cs.json')
})

test('the same id in two files is refused', () => {
  expect(() => readBank({ ...empty, cs: [good], ml: [good] })).toThrow('cs-001 is used twice')
})
