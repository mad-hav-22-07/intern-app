import { expect, test } from 'vitest'
import { sumsIn } from './sums'

test.each([
  ['so 70 lakh / 30 = 2.3 lakh a day', [{ quote: '70 lakh / 30 = 2.3 lakh', result: null }]],
  ['70 lakh / 30 = 3.3 lakh 5', [{ quote: '70 lakh / 30 = 3.3 lakh', result: '2.33 lakh' }]],
  ['100 - 20 = 80, 80 + 20 = 120', [{ quote: '100 - 20 = 80', result: null }, { quote: '80 + 20 = 120', result: '100' }]],
  ['220 x 60 = 13,200 - 6000 = 7,200', [{ quote: '220 x 60 = 13,200', result: null }]],
])('checks the sums in “%s”', (answer, sums) => {
  expect(sumsIn(answer)).toEqual(sums)
})

test.each(['1/4 + 1/2 = 3/4', '48/52 × 4/51 = 16/221', '2^3 - 2 = 6', 'E = 1 + E/2 + F/2 = 6', '2(3+4) + 1 = 15', '9.6 + 2 lakh = 11.6 lakh', '10 x 5 + 4 x 5 = 50 + 20 = 70'])(
  'leaves “%s” alone, because it can’t read it for sure',
  (answer) => expect(sumsIn(answer)).toEqual([]),
)

test('a long line of numbers doesn’t hang the server', () => {
  // Shorter ones first, so that a slow pattern fails here and doesn't run for hours.
  for (const many of [14, 200]) {
    const line = Array.from({ length: many }, (_, i) => i + 1).join(' + ')
    const start = performance.now()
    expect(sumsIn(line)).toEqual([])
    expect(performance.now() - start, `${many} numbers`).toBeLessThan(100)
    expect(sumsIn(`${line} = ${(many * (many + 1)) / 2}`)).toMatchObject([{ result: null }])
  }
})
