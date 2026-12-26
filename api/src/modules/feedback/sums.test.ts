import { describe, expect, test } from 'vitest'
import { CASES, caseTexts } from '@/data/cases'
import { amount, checkSum, correctSums, plainlyWrong, workedSum } from './sums'

test.each([
  ['10000 * 40% * 1.5', '10,000 × 40% × 1.5 = 6,000'],
  ['1.2 crore * 1.5 * 8%', '1.2 crore × 1.5 × 8% = 14.4 lakh'],
  ['₹1.95 crore + ₹21 lakh − ₹1.5 crore', '1.95 crore + 21 lakh − 1.5 crore = 66 lakh'],
  ['1000 × (300 − 105)', '1,000 × (300 − 105) = 1.95 lakh'],
  ['35 lakh ÷ 30 + 35 lakh ÷ 90', '35 lakh ÷ 30 + 35 lakh ÷ 90 ≈ 1.56 lakh'],
  ['6 * 0.5 - 5', '6 × 0.5 − 5 = −2'],
  ['8000 * -2', '8,000 × −2 = −16,000'],
  ['40% of 10,000', '40% × 10,000 = 4,000'],
  ['2 x 3x4', '2 × 3 × 4 = 24'],
  ['10 / 4 / 5', '10 ÷ 4 ÷ 5 = 0.5'],
  ['1220 + 20%', '1,220 + 20% = 1,464'],
  ['100% - 60% - 15%', '100% − 60% − 15% = 25%'],
  ['500 + 20% * 1000', '500 + 20% × 1,000 = 700'],
  ['31.1 cr / 8000', '31.1 crore ÷ 8,000 = 38,875'],
  ['12 lakh / (35 * 22)', '12 lakh ÷ (35 × 22) ≈ 1,558'],
  ['1010 * 1.25', '1,010 × 1.25 = 1,262.5'],
])('%s is worked out', (sum, shown) => expect(workedSum(sum)).toBe(shown))

test.each([
  '', '42', 'process.exit()', '2 ** 3', '1 / 0', '5 *', '(2 + 3', '2 + 3)', '10 20', '4 students * 3', '1e9 * 2', `${'('.repeat(500)}1`,
])('%s is not a sum we work out', (text) => expect(workedSum(text)).toBeNull())

describe('a sum in an answer', () => {
  const verdict = (sum: string, says: string, answer = `${sum} = ${says}`) => checkSum(sum, says, answer)?.right ?? null

  test.each([
    ['1.2 crore / 120', '1 lakh'],
    ['2520 * 180', '4,53,600'],
    ['453600 + 76800', '5.3 lakh'],
    ['320 * 30', 'about 10,000'],
    ['1010 * 1.25', '1250'],
    ['231000000 / 8000', '29,000'],
    ['6.144 crore / 12', '51 lakh'],
    ['28.7 / 35', '82%'],
    ['95 lakh', '0.95 crore'],
    ['2.7 crore + 1.4 crore', '4.1 crore'],
    ['90k - 2 lakh', '-1.1 L'],
    ['40 * 135', '5400 L'],
  ])('%s is %s, rounded or not', (sum, says) => expect(verdict(sum, says)).toBe(true))

  test.each([
    ['1.2 crore / 120', '10 lakh'],
    ['7 * 8', '55'],
    ['15000 * 195', '28.25 lakh'],
    ['40 * 40', '2000'],
    ['12 lakh * 100', '1.2 crore'],
    ['1000 * 5%', '5000'],
    ['95 lakh', '9.5 crore'],
    ['95 lakh', '9.5 cr'],
    ['12 lakh + 6 lakh', '20 L'],
    ['40 * 135', '6400 L'],
  ])('%s is not %s', (sum, says) => expect(verdict(sum, says)).toBe(false))

  test.each([
    ['a unit left out on one side', '1.4 * 25%', '35 lakh'],
    ['a percent sign left out', '10000 * 40 * 1.5', '6000'],
    ['a share written as a percentage', '30000 / 200000', '15'],
    ['a unit left out in one of two places', '9.6 + 2 lakh', '11.6 lakh'],
    ['a rest given as a percentage', '100 - 40%', '60%'],
    ['a unit only in the result', '12 + 6 - 3', '15 lakh'],
    ['a unit only in the result, rounded', '4.23 + 1.12', '5.4 lakh'],
    ['a unit in one place of three', '90000 + 2 - 1 lakh', '1.9 lakh'],
    ['no unit where one is needed', '1.4 * 25%', '50 lakh'],
    ['a number alone', '2000', '3000'],
    ['a result with no number', '5 * 5', 'many'],
    ['a fall written with a minus', '15000 * 195', '-29.25 lakh'],
    ['a loss written without one', '20 - 45', '25'],
  ])('%s is not called wrong', (_what, sum, says) => expect(verdict(sum, says)).toBeNull())

  test('it is not called wrong when the model copied a number that the student never wrote', () => {
    const answer = '12,000 students buy 2 cups, so 24000 cups'
    expect(checkSum('10000 * 2', '24000', answer)).toBeNull()
    expect(checkSum('12000 * 2', '25000', answer)).toBeNull()
    expect(checkSum('12000 * 2', '24000', answer)).toMatchObject({ right: true })
  })

  test('a sum that goes on after its result is not called wrong', () => {
    const answer = '85000 x 195 + 55000 x 105 = 1.66 crore + 0.58 crore = 2.24 crore'
    expect(checkSum('85000 x 195 + 55000 x 105', '1.66 crore', answer)).toBeNull()
    expect(checkSum('85000 x 195 + 55000 x 105', '2.24 crore', answer)).toMatchObject({ right: true })
    expect(checkSum('7 x 8', '55', '7 x 8 = 55 - so about 50')).toMatchObject({ right: false })
  })

  test('the right result is given in the unit and the form that the student uses', () => {
    const told = (sum: string, says: string) => {
      const { shown, result, said } = checkSum(sum, says, `${sum} = ${says}`)!
      return `${shown} is ${result}, not ${said}`
    }
    expect(told('12 + 6 - 3', '16 lakh')).toBe('12 lakh + 6 lakh − 3 lakh is 15 lakh, not 16 lakh')
    expect(told('2.7 cr + 1.4', '4.4 cr')).toBe('2.7 crore + 1.4 crore is 4.1 crore, not 4.4 crore')
    expect(told('28.7 / 35', '72%')).toBe('28.7 ÷ 35 is 82%, not 72%')
  })

  test('the same number written in another way is still theirs', () => {
    expect(checkSum('14000000 * 0.25', '3.5 lakh', '1.4 crore x 25% = 3.5 lakh')).toMatchObject({ right: false, value: 3_500_000 })
    expect(checkSum('10000 * 3', '40000', '10k x 3 = 40k')).toMatchObject({ right: false })
  })
})

describe('a wrong sum that the model left out', () => {
  const found = (answer: string, caseText = '') => plainlyWrong(answer, caseText).map(({ quote, result }) => `${quote}, not ${result.result}`)

  test.each([
    ['- shops: 30 x 40 = 1,400 a day', '30 x 40 = 1,400, not 1,200'],
    ['franchise 30 x 3.8L = 114L = 11.4 cr', '114L = 11.4 cr, not 1.14 crore'],
    ['100 x 20 = 2000 + 500 = 2,600', '2000 + 500 = 2,600, not 2,500'],
  ])('is found in "%s"', (answer, wrong) => expect(found(answer)).toEqual([wrong]))

  test.each([
    '20 people x 5 x 4 = 400',
    '10-12 = 11 on average',
    'open 9 - 5 = 8 hrs',
    '5-10% of 200 = 15',
    '200 + 100 x 3 = 900',
    '12 / 3 x 2 = 2',
    '60% + 30% = 80%',
    '5 x 4 = 2 x 10',
    '5 x 4 = 18 to 22',
    '3 x 5 => 20 with a buffer',
    '1.4 x 25% = 35 lakh',
    '30 x 2 = 60 = 1 hr',
    '14 lakh x 5 = 70 lakh = 35 lakh homes',
  ])('is not seen in "%s"', (answer) => expect(found(answer)).toEqual([]))

  test('"L" is not taken for lakh where litres come up', () => {
    expect(found('12 L x 4 = 58 L')).toHaveLength(1)
    expect(found('12 L x 4 = 58 L', 'How many litres of milk?')).toEqual([])
  })

  test('is not seen in our own solutions', async () => {
    for (const { id, kind } of CASES) expect(found((await caseTexts(kind))[id].solution.join('\n')), id).toEqual([])
  })
})

test('every sum in our own solutions is right', async () => {
  const EQUATION = /(?<![\d)×÷+−] ?)((?:−?₹?[\d,.]+(?:%| lakh| crore)?|\()[^=≈:a-z]*?(?: (?:lakh|crore)[^=≈:a-z]*?)*) [=≈] (−?₹?[\d,.]+(?:%| lakh| crore)?)/g
  let checked = 0
  for (const { id, kind } of CASES) {
    for (const step of (await caseTexts(kind))[id].solution) {
      for (const [whole, sum, says] of step.matchAll(EQUATION)) {
        const result = checkSum(sum, says, step)
        if (!result) continue
        checked++
        expect(result.right, `${id}: ${whole}`).toBe(true)
      }
      expect(correctSums(step), id).toBe(step)
    }
  }
  expect(checked).toBeGreaterThan(150)
})

test('a chain in the model’s own text is left alone', () => {
  const chain = '10 x 5 + 4 x 5 = 50 + 20 = 70'
  expect(correctSums(chain)).toBe(chain)
})

test('a wrong result in the model’s own text is put right, and the rest is left alone', () => {
  expect(correctSums('Use 10,000 × 40% × 2 = 80,000 cups.')).toBe('Use 10,000 × 40% × 2 = 8,000 cups.')
  expect(correctSums('₹60 × 5 lakh = ₹30 crore')).toBe('₹60 × 5 lakh = ₹3 crore')
  for (const text of ['Use 10,000 × 40% × 2 = 8,000 cups.', 'That is (3 + 4) × 2 + 1 = 15.', 'Say 9,000, not 9,400.', 'a = b']) {
    expect(correctSums(text)).toBe(text)
  }
})

test('amounts are written the Indian way', () => {
  expect([950, 14000, 530400, 139500000, 0.1366, -425000].map(amount)).toEqual(['950', '14,000', '5.3 lakh', '13.95 crore', '0.137', '−4.25 lakh'])
})

test.each([
  ['plainlyWrong', (text: string) => plainlyWrong(text, '')],
  ['correctSums', correctSums],
])('a long line of numbers doesn’t hang the server in %s', (_name, read) => {
  // Shorter ones first, so that a slow pattern fails here and doesn't run for hours.
  for (const many of [24, 200]) {
    const line = Array.from({ length: many }, (_, i) => i + 1).join(' + ')
    const start = performance.now()
    read(`${line} items = 300`)
    expect(performance.now() - start, `${many} numbers`).toBeLessThan(100)
  }
})
