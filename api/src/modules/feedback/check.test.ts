import { describe, expect, test } from 'vitest'
import { toFeedback, wordsIn } from './check'
import type { Reply } from './reply'

const ANSWER = `Split into students, staff & visitors.
Students: 10,000 x 40% x 1.5 = 6,000 cups
Staff: 2000 x 60% x 2 = 2400 cups
Total is about 11,400 cups — the 40% matters most`

const problem = (changes: Partial<Reply['problems'][number]>): Reply['problems'][number] => ({
  part: 'assumptions',
  quote: 'the 40% matters most',
  wrong: 'You give no reason for it.',
  why: 'The interviewer will ask.',
  fix: 'Say why some buy nothing outside.',
  sum: '',
  ...changes,
})
const reply = (changes: Partial<Reply> = {}): Reply => ({
  attempt: 'real',
  sums: [{ quote: 'Staff: 2000 x 60% x 2 = 2400 cups', sum: '2000 * 60% * 2', says: '2400', leadsTo: '' }],
  problems: [],
  works: [],
  parts: { split: 'good', assumptions: 'good', sums: 'good', answer: 'good', check: 'missing' },
  standing: 'The split is sound.',
  next: 'Test the total from the sellers.',
  ...changes,
})
const checked = (answer: string, changes: Partial<Reply>, solutionOpened = false) =>
  toFeedback('Guesstimate', 'About 10,000 students and 2,000 staff.', { answer, solutionOpened }, reply(changes))!
const check = (changes: Partial<Reply>) => checked(ANSWER, changes)
const stateOf = (changes: Partial<Reply>, id: string) => check(changes).parts.find((part) => part.id === id)!.state

describe('words from the answer', () => {
  test.each([
    ['split into students, staff and visitors', null],
    ['Split into students staff & visitors', 'Split into students, staff & visitors'],
    ['10,000 × 40% × 1.5 = 6,000', '10,000 x 40% x 1.5 = 6,000'],
    ['10000*40%*1.5', '10,000 x 40% x 1.5'],
    ['11,400 cups - the 40%', '11,400 cups — the 40%'],
    ['cups Staff: 2000', 'cups\nStaff: 2000'],
    ['400', null],
    ['1.5 = 6', null],
    ['everyone buys two cups', null],
    ['…', null],
    ['', null],
  ])('%s', (quote, found) => expect(wordsIn(ANSWER, quote)).toBe(found))

  test('works in Tamil and Hindi too', () => {
    expect(wordsIn('மாணவர்கள் 40% வாங்குவார்கள்', 'மாணவர்கள் 40%')).toBe('மாணவர்கள் 40%')
  })
})

test('a problem about words the student never wrote is dropped, and one about something missing is kept', () => {
  const { problems } = check({
    problems: [
      problem({ quote: 'everyone buys two cups' }),
      problem({ quote: 'The 40% matters most.' }),
      problem({ part: 'check', quote: '' }),
    ],
  })
  expect(problems.map(({ part, quote }) => [part, quote])).toEqual([['assumptions', 'the 40% matters most'], ['check', null]])
})

test('when no problem holds up, there is no feedback, but none to begin with is a good answer', () => {
  expect(check({ problems: [problem({ quote: 'everyone buys two cups' })] })).toBeNull()
  expect(check({}).problems).toEqual([])
})

test('praise for words the student never wrote is dropped', () => {
  const works = [{ quote: 'I asked 20 friends', why: 'You used real data.' }, { quote: 'the 40% matters most', why: 'You name the guess that decides it.' }]
  expect(check({ works }).works).toEqual([works[1]])
})

test('the same words are not praised and criticised', () => {
  const works = [{ quote: '40% matters most', why: 'You name the guess that decides it.' }]
  expect(check({ works, problems: [problem({})] }).works).toEqual([])
})

test('quotation marks go when the student did not write the words, and stay for the case and for what to say', () => {
  const { problems: [one], standing } = check({
    standing: 'You say "all students buy" and "the 40% matters most".',
    problems: [problem({ wrong: 'The case says “10,000 students”, not "20,000 students".', fix: 'Say "about 9,000 cups a day".' })],
  })
  expect(standing).toBe('You say all students buy and "the 40% matters most".')
  expect(one.wrong).toBe('The case says “10,000 students”, not 20,000 students.')
  expect(one.fix).toBe('Say "about 9,000 cups a day".')
})

describe('sums', () => {
  const SLIP = ANSWER.replace('6,000', '8,000')
  const WRONG = { quote: 'Students: 10,000 x 40% x 1.5 = 8,000 cups', sum: '10000 * 40% * 1.5', says: '8,000', leadsTo: 'Total is about 11,400 cups' }

  test('a wrong one becomes a problem that our code words, and the standing says so', () => {
    const { problems, standing, parts } = checked(SLIP, { sums: [WRONG] })
    expect(problems).toEqual([
      {
        part: 'sums',
        quote: 'Students: 10,000 x 40% x 1.5 = 8,000 cups',
        wrong: '10,000 × 40% × 1.5 comes to 6,000, not 8,000.',
        why: expect.stringContaining('what you build on this one is off too'),
        fix: 'Write 6,000 here. Redo any line that uses it. Then see whether “Total is about 11,400 cups” still holds.',
        sum: null,
      },
    ])
    expect(standing).toBe('The split is sound. One of your sums is wrong, and later lines change with it.')
    expect(parts.find((part) => part.id === 'sums')!.state).toBe('needs work')
  })

  test('a big slip comes first, a small one last', () => {
    const problems = [problem({})]
    expect(checked(SLIP, { sums: [WRONG], problems }).problems.map((p) => p.part)).toEqual(['sums', 'assumptions'])
    const small = checked('7 x 8 = 60. No reason given.', {
      sums: [{ quote: '7 x 8 = 60', sum: '7 * 8', says: '60', leadsTo: '' }],
      problems: [problem({ quote: 'No reason given' })],
    })
    expect(small.problems.map((p) => p.part)).toEqual(['assumptions', 'sums'])
    expect(small.problems[1].why).not.toContain('build on')
  })

  test('a final answer that rests on a sum far off is not called good', () => {
    const states = (leadsTo: string) =>
      checked('31.1 cr / 8000 = 3,900\nAns: ~4000 loads', {
        sums: [{ quote: '31.1 cr / 8000 = 3,900', sum: '31.1 crore / 8000', says: '3,900', leadsTo }],
      }).parts.find((part) => part.id === 'answer')!.state
    expect([states('Ans: ~4000 loads'), states('')]).toEqual(['needs work', 'good'])
  })

  test('it is not called wrong when the right result stands in the same words', () => {
    const answer = '220 x 60 = 13,200 - 6000 = 7,200 a day'
    const misread = { quote: '220 x 60 = 13,200 - 6000 = 7,200', sum: '220 * 60', says: '7,200', leadsTo: '' }
    expect(checked(answer, { sums: [misread] }).problems).toEqual([])
  })

  describe('the lines after a wrong one', () => {
    const FARE = 'Flats: 300 x 4 = 900 people\n900 x 20% = 180 riders\n180 x 30 = 5,400\nSo about 5,000 a day'
    const sums = [
      { quote: '300 x 4 = 900', sum: '300 * 4', says: '900', leadsTo: 'So about 5,000 a day' },
      { quote: '900 x 20% = 180', sum: '900 * 20%', says: '180', leadsTo: 'So about 5,000 a day' },
      { quote: '180 x 30 = 5,400', sum: '180 * 30', says: '5,400', leadsTo: '' },
    ]

    test('are worked out again with the right result', () => {
      expect(checked(FARE, { sums }).problems[0].fix).toBe(
        'Write 1,200 here. With it, 1,200 × 20% = 240, then 240 × 30 = 7,200. Then see whether “So about 5,000 a day” still holds.',
      )
    })

    test('a conclusion that was worked out again is not asked about', () => {
      const [first, ...rest] = sums
      expect(checked(FARE, { sums: [{ ...first, leadsTo: '180 x 30 = 5,400' }, ...rest] }).problems[0].fix).toMatch(/= 7,200\.$/)
    })

    test('are left alone when the number stood in the answer before, or when another sum is wrong too', () => {
      const [first, second, third] = sums
      const twice = checked(`There are 900 shops.\n${FARE}`, { sums })
      const two = checked(FARE.replace('180 riders', '270 riders'), { sums: [first, { ...second, quote: '900 x 20% = 270', says: '270' }, third] })
      for (const { problems } of [twice, two]) expect(problems[0].fix).toContain('Redo any line that uses it.')
      expect(two.standing).toContain('2 of your sums are wrong.')
    })
  })

  test('the model does not tell a wrong one again as another problem', () => {
    const again = problem({ part: 'answer', quote: 'Total is about 11,400 cups', wrong: 'It rests on a step that is not shown.', sum: '10000 * 1.5 * 40%' })
    expect(checked(SLIP, { sums: [WRONG], problems: [again, problem({})] }).problems.map((p) => p.part)).toEqual(['sums', 'assumptions'])
  })

  test('a part is not marked down for a wrong one that has its own problem, and it is told only once', () => {
    const again = problem({ part: 'split', quote: '10,000 x 40% x 1.5', wrong: 'That is 6,000 cups, not 8,000.' })
    const feedback = checked(SLIP, {
      sums: [WRONG],
      problems: [again],
      parts: { ...reply().parts, split: 'weak' },
      standing: 'The method works, but the students drink 6,000 cups, not 8,000.',
    })
    expect(feedback.problems.map((p) => p.part)).toEqual(['sums'])
    expect(feedback.parts[0]).toMatchObject({ id: 'split', state: 'good' })
    expect(feedback.standing).toBe('The method works, but the students drink 6,000 cups, not 8,000.')
  })

  test('one that the model did not list is still found, and only once if it did', () => {
    const answer = 'Own: 30 x 9L = 2.7 cr\nFranchise: 30 x 3.8L = 114L = 11.4 cr'
    const missed = checked(answer, { sums: [{ quote: '30 x 9L = 2.7 cr', sum: '30 * 9 lakh', says: '2.7 crore', leadsTo: '' }] })
    expect(missed.problems).toMatchObject([{ part: 'sums', quote: '114L = 11.4 cr', wrong: '114 lakh comes to 1.14 crore, not 11.4 crore.' }])
    expect(missed.standing).toContain('One of your sums is wrong.')
    const listed = checked(answer, { sums: [{ quote: '30 x 3.8L = 114L = 11.4 cr', sum: '30 * 3.8 lakh', says: '11.4 crore', leadsTo: '' }] })
    expect(listed.problems.map((p) => p.wrong)).toEqual(['30 × 3.8 lakh comes to 1.14 crore, not 11.4 crore.'])
  })

  test('one that is mostly made of numbers the student does not have is not done for them, unless our solution is open', () => {
    const ours = [problem({ sum: '500 * 3 * 7 - 40' })]
    expect(check({ problems: ours }).problems[0].sum).toBeNull()
    expect(checked(ANSWER, { problems: ours }, true).problems[0].sum).toBe('500 × 3 × 7 − 40 = 10,460')
  })

  test('the model has no say in whether one is right', () => {
    const claim = problem({ part: 'sums', quote: '2000 x 60% x 2 = 2400', wrong: 'This should be 2,600.' })
    const { problems } = check({ problems: [claim, problem({})] })
    expect(problems.map((p) => p.part)).toEqual(['assumptions'])
    expect(stateOf({ problems: [claim, problem({})], parts: { ...reply().parts, sums: 'weak' } }, 'sums')).toBe('good')
  })

  test('the result under a fix is ours, and a calculation we can’t read is left out', () => {
    const sums = ['2000 * 60% * 2', '2000 staff * 2', ''].map((sum) => check({ problems: [problem({ sum })] }).problems[0].sum)
    expect(sums).toEqual(['2,000 × 60% × 2 = 2,400', null, null])
  })

  test('an answer without any is told that they are missing', () => {
    expect(stateOf({ sums: [] }, 'sums')).toBe('missing')
  })
})

test('a part with a problem is never called good', () => {
  expect(stateOf({ problems: [problem({})] }, 'assumptions')).toBe('needs work')
  expect(stateOf({ problems: [problem({ part: 'check', quote: '' })] }, 'check')).toBe('missing')
})

test('a part is not called missing when its words are quoted', () => {
  expect(stateOf({ problems: [problem({ part: 'check' })] }, 'check')).toBe('needs work')
})

test.each(['empty', 'unrelated'] as const)('an answer that is %s has every part missing and nothing that works', (attempt) => {
  const feedback = check({
    attempt,
    standing: 'There is no idea here to check.',
    problems: [problem({ quote: '' }), problem({ part: 'check', quote: '' })],
    works: [{ quote: 'the 40% matters most', why: 'Good.' }],
  })
  expect(new Set(feedback.parts.map((p) => p.state))).toEqual(new Set(['missing']))
  expect(feedback).toMatchObject({ standing: 'There is no idea here to check.', works: [], problems: [{ part: 'assumptions' }] })
})

describe('a short case, which gives no figures', () => {
  const answer = 'Revenue is flat, so I look at costs first, and at milk prices before anything else.'
  const missing = problem({ part: 'sums', quote: '', wrong: 'You show no sums.' })
  const focus = problem({ part: 'focus', quote: 'milk prices before anything else' })
  const parts = { structure: 'good', focus: 'weak', sums: 'missing', recommendation: 'good', risks: 'missing' } as const
  const short = (answer: string, changes: Partial<Reply>) =>
    toFeedback('Short case', 'Profit fell 20%.', { answer, solutionOpened: false }, reply({ sums: [], parts, problems: [missing, focus], ...changes }))!

  test('is not marked down for having no sums', () => {
    const { parts, problems } = short(answer, {})
    expect(parts.map(({ id }) => id)).toEqual(['structure', 'focus', 'recommendation', 'risks'])
    expect(problems.map(({ part }) => part)).toEqual(['focus'])
  })

  test('is still told of a wrong sum, under its own heading', () => {
    const { parts, problems } = short(`${answer} Say 200 x 30 = 8,000 litres.`, {})
    expect(parts).toContainEqual({ id: 'sums', label: 'Sums', state: 'needs work' })
    expect(problems[0]).toMatchObject({ part: 'sums', wrong: '200 × 30 comes to 6,000, not 8,000.' })
  })
})
