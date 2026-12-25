import { expect, test } from 'vitest'
import { marksIn, piecesOf } from './marks'

const ANSWER = 'People: 10,000 x 40% = 4,000\nAnswer: 5,000 cups'

test('words that are gone or were never there get no mark', () => {
  expect(marksIn(ANSWER, ['5,000 cups', null, '6,000 cups', 'People'])).toEqual([
    { n: 1, from: 37, to: 47 },
    { n: 4, from: 0, to: 6 },
  ])
})

test('marks that overlap or start together lose no text', () => {
  const pieces = piecesOf(ANSWER, marksIn(ANSWER, ['10,000 x 40% = 4,000', '40% = 4,000\nAnswer', '10,000']))
  expect(pieces.map(({ text }) => text).join('')).toBe(ANSWER)
  expect(pieces.filter(({ marked }) => !marked).map(({ text }) => text)).toEqual(['People: ', ': 5,000 cups'])
  expect(pieces.filter(({ starts }) => starts.length).map(({ text, starts }) => [text, starts])).toEqual([
    ['10,000', [1, 3]],
    ['40% = 4,000', [2]],
  ])
})
