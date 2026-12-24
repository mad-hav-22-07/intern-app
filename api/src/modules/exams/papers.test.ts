import { expect, test, vi } from 'vitest'
import { drawPaper, PAPERS } from './papers'

vi.mock('./files', () => {
  const levels = [...Array(30).fill('easy'), ...Array(30).fill('medium'), ...Array(30).fill('hard')]
  const cs = levels.map((difficulty, i) => ({
    id: `cs-${i}`,
    topic: 'Test',
    difficulty,
    text: `${difficulty} ${i}`,
    options: ['a', 'b', 'c', 'd'],
    answer: 0,
    explain: 'x',
  }))
  const probability = cs.slice(0, 15).map((q) => ({ ...q, id: `p-${q.id}` }))
  const empty = { aptitude: [], consulting: [], finance: [], mechanical: [], ml: [], reasoning: [], verbal: [] }
  return { questionFiles: { ...empty, cs, probability } }
})

const paper = (id: string) => PAPERS.find((p) => p.id === id)!
const value = (s: string) => Math.round(Number(s) * 100)

test('the same key gives the same paper and another key a different one', () => {
  for (const p of [paper('e1'), paper('e2')]) {
    expect(drawPaper(p, 'one')).toEqual(drawPaper(p, 'one'))
    expect(drawPaper(p, 'one')).not.toEqual(drawPaper(p, 'two'))
  }
})

test('a medium paper mixes difficulties, easiest first', () => {
  const levels = drawPaper(paper('e1'), 'one').map((q) => q.text.split(' ')[0])
  expect(levels).toEqual([...Array(6).fill('easy'), ...Array(10).fill('medium'), ...Array(4).fill('hard')])
})

test('a section with only one difficulty still fills its paper, without repeats', () => {
  const questions = drawPaper(paper('e3'), 'one')
  expect(new Set(questions.map((q) => q.text)).size).toBe(15)
})

test('mental maths has 80 different sums, each with one right answer and close wrong ones', () => {
  for (let i = 0; i < 25; i++) {
    const sums = drawPaper(paper('e2'), `key ${i}`)
    expect(new Set(sums.map((q) => q.text)).size).toBe(80)
    for (const q of sums) {
      const right = solve(q.text)
      expect(value(q.options[q.answer]), q.text).toBe(right)
      expect(new Set(q.options).size, q.text).toBe(4)
      expect(q.options.filter((o) => value(o) === right), q.text).toHaveLength(1)
      expect(q.options.every((o) => value(o) > 0), q.text).toBe(true)
    }
  }
})

/** Works the sum out from its text, in hundredths, without using the code that wrote it. */
function solve(text: string): number {
  const [a, op, b] = text.replace('% of', ' % of').replace('/', ' / ').replace(/ of /, ' ').split(' ')
  const [x, y] = [Number(a), Number(b)]
  if (op === '/') {
    const whole = Number(text.split(' of ')[1])
    return Math.round((x / y) * whole * 100)
  }
  if (op === '%') return Math.round(x * y)
  const result = { '+': x + y, '−': x - y, '×': x * y, '÷': x / y }[op!]!
  return Math.round(result * 100)
}
