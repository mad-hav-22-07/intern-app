import type { Random } from './random'

type Sum = { text: string; answer: number; show?: (n: number) => string }

const hundredths = (n: number) => (n / 100).toFixed(2)

// Easier sums first. Every answer is a whole number, or a whole number of hundredths.
const KINDS: ((r: Random) => Sum)[][] = [
  [
    (r) => add(r.between(12, 99), r.between(12, 99)),
    (r) => subtract(r.between(12, 60), r.between(12, 60)),
    (r) => multiply(r.between(3, 9), r.between(12, 49)),
    (r) => divide(r.between(11, 40), r.between(3, 9)),
  ],
  [
    (r) => add(r.between(120, 999), r.between(120, 999)),
    (r) => subtract(r.between(120, 700), r.between(120, 700)),
    (r) => multiply(r.between(11, 19), r.between(12, 60)),
    (r) => percent(r.pick([5, 10, 20, 25, 30, 40, 60, 75]), r.between(3, 40) * 20),
  ],
  [
    (r) => multiply(r.between(21, 99), r.between(21, 99)),
    (r) => divide(r.between(21, 99), r.between(12, 25)),
    (r) => percent(r.pick([15, 35, 45, 55, 65, 85, 95]), r.between(6, 60) * 20),
    (r) => {
      const [a, b] = [r.between(105, 4999), r.between(105, 4999)]
      return { text: `${hundredths(a)} + ${hundredths(b)}`, answer: a + b, show: hundredths }
    },
    (r) => {
      const [top, bottom] = r.pick([[2, 3], [3, 4], [3, 5], [5, 6], [5, 8], [7, 8], [4, 9]])
      const part = r.between(12, 60)
      return { text: `${top}/${bottom} of ${part * bottom}`, answer: part * top }
    },
  ],
]

const add = (a: number, b: number): Sum => ({ text: `${a} + ${b}`, answer: a + b })
const subtract = (answer: number, b: number): Sum => ({ text: `${answer + b} − ${b}`, answer })
const multiply = (a: number, b: number): Sum => ({ text: `${a} × ${b}`, answer: a * b })
const divide = (answer: number, b: number): Sum => ({ text: `${answer * b} ÷ ${b}`, answer })
const percent = (p: number, of: number): Sum => ({ text: `${p}% of ${of}`, answer: (p * of) / 100 })

/** `count` different sums, each with the right answer first among its options. */
export function mentalMaths(random: Random, count: number) {
  const sums = new Map<string, Sum>()
  while (sums.size < count) {
    const kinds = KINDS[Math.floor((sums.size * KINDS.length) / count)]
    const sum = random.pick(kinds)(random)
    sums.set(sum.text, sum)
  }
  return [...sums.values()].map(({ text, answer, show = String }) => {
    // One wrong option ends in the right digit, so checking the last digit isn't enough.
    const near = (steps: number[], n: number) =>
      random.shuffle(steps).filter((step) => answer + step > 0).slice(0, n)
    const steps = [0, ...near([-20, -10, 10, 20], 1), ...near([-11, -9, -3, -2, -1, 1, 2, 3, 9, 11], 2)]
    return {
      text,
      options: steps.map((step) => show(answer + step)),
      answer: 0,
      explain: `${text} = ${show(answer)}`,
    }
  })
}
