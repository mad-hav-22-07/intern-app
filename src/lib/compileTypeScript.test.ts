import { beforeEach, expect, test, vi } from 'vitest'
import { PROBLEM_MAP } from '@/data/coding'
import { SOLUTIONS } from '../../scripts/solutions/drivers/typescript'
import { askEngine } from './engine'
import { buildProgram, encodeCases, fmtValue, parseRun, starterFor } from './harness'
import { runCases } from './judge'
import { stripTypes } from './stripTypes'

vi.mock('./engine', () => ({ askEngine: vi.fn() }))
const engine = vi.mocked(askEngine)
beforeEach(() => void engine.mockImplementation(async (_file, code) => ({ answer: stripTypes(code as string) as never })))

/** What the JavaScript worker does with a program. */
function passes(id: string, code: string) {
  const { signature, cases } = PROBLEM_MAP[id]
  const stripped = stripTypes(code)
  if ('compileError' in stripped) throw new Error(stripped.compileError)
  const lines = encodeCases(signature, cases).split('\n')
  const out: string[] = []
  const program = new Function('readline', 'print', buildProgram('typescript', signature, stripped.js))
  program(() => lines.shift() ?? '', (line: string) => out.push(line))
  const { results } = parseRun(out.join('\n'))
  return cases.every((c, i) => results.get(i)?.ok && results.get(i)!.value === fmtValue(c.expected))
}

test.each(Object.entries(SOLUTIONS))('%s: the solution passes, and what the editor opens with does not', (id, code) => {
  expect(passes(id, code)).toBe(true)
  expect(passes(id, `export ${code}`)).toBe(true)
  expect(passes(id, starterFor(PROBLEM_MAP[id], 'typescript'))).toBe(false)
})

test('a type error still runs, and a syntax error says where', () => {
  expect(stripTypes('const n: number = "a"')).toHaveProperty('js')
  expect(stripTypes('function f(): number {\n  return (1\n}')).toEqual({ compileError: "Line 3: ')' expected." })
})

test('the compiler not loading is never a wrong answer', async () => {
  engine.mockResolvedValue({ stopped: 'loading' })
  const { signature, cases } = PROBLEM_MAP['cp-pair-sum']
  const report = await runCases('typescript', SOLUTIONS['cp-pair-sum'], signature, cases)
  expect(report.judgeDown).toMatch(/didn’t load/)
  expect(report.cases.map((c) => c.verdict)).toEqual(cases.map(() => 'judge-down'))
})
