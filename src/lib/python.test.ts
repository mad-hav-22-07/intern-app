import { readFileSync, statSync } from 'node:fs'
import { loadPyodide } from 'pyodide'
import { beforeAll, expect, test } from 'vitest'
import { buildProgram, parseRun, type CType, type Signature } from './harness'
import { LIBRARY_BYTES, WASM_BYTES, whyNoPython } from './python'
import { ABOUT, RUNNER } from './pythonRun'

const file = (name: string) => `node_modules/pyodide/${name}`

test('the numbers written down are those of the installed Python', () => {
  expect(statSync(file('pyodide.asm.wasm')).size).toBe(WASM_BYTES)
  expect(statSync(file('python_stdlib.zip')).size).toBe(LIBRARY_BYTES)
  const read = (name: string) => JSON.parse(readFileSync(file(name), 'utf8'))
  expect({ ...read('pyodide-lock.json').info, version: read('package.json').version }).toEqual(ABOUT)
})

const iphone = (version: string) => `Mozilla/5.0 (iPhone; CPU iPhone OS ${version} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0 Mobile/15E148 Safari/604.1`
const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Safari/605.1.15'

test('iOS 18.0 to 18.5 is told to update, also on an iPad that calls itself a Mac', () => {
  const why = (userAgent: string, maxTouchPoints = 5) => whyNoPython({ userAgent, maxTouchPoints })
  expect(why(iphone('18_5'))).toMatch(/iOS 18.6/)
  expect(why(mac)).toMatch(/iOS 18.6/)
  expect([why(iphone('17_7')), why(iphone('18_6')), why(iphone('26_1')), why(mac, 0)]).toEqual([null, null, null, null])
})

const sig: Signature = { name: 'twice', params: [{ name: 'n', type: 'int' }], returns: 'int' }
const twice = (...body: string[]) => ['class Solution:', '    def twice(self, n):', ...body.map((line) => `        ${line}`)].join('\n')
let run: (code: string, returns?: CType) => { printed: string; values: string[]; problem?: [string, string] }

beforeAll(async () => {
  const python = await loadPyodide()
  python.runPython(RUNNER)
  const start = python.globals.get('_run')
  run = (code, returns = 'int') => {
    let raw = ''
    python.setStdout({ write: (bytes) => ((raw += new TextDecoder().decode(bytes)), bytes.length) })
    const problem = start(buildProgram('python', { ...sig, returns }, code), '2\n3\n4\n')?.toJs()
    const { stdout, results } = parseRun(raw)
    return { printed: stdout, values: [...results.values()].map((r) => r.value), problem }
  }
}, 60_000)

test('nothing a run leaves behind reaches the next one', () => {
  run(`import builtins, sys\nleft = 1\nbuiltins.sorted = None\nbuiltins.also = 1\nsys.setrecursionlimit(50)\n${twice('return n')}`)
  const check = 'print("left" in globals(), "also" in dir(__builtins__), sorted([2, 1]), sys.getrecursionlimit() > 500)'
  expect(run(`import sys\n${check}\n${twice('return n * 2')}`)).toEqual({ printed: 'False False [1, 2] True', values: ['6', '8'] })
})

test('a module that a run changes is itself again in the next one', () => {
  run(`import collections, decimal, heapq, math, sys\nmath.sqrt = heapq.heappop = collections.Counter = None\ndecimal.getcontext().prec = 2\nsys.modules['re'] = None\nsys.stdout.write = len\n${twice('return n')}`)
  const check = 'print(math.sqrt(9), heapq.heappop([1]), len(collections.Counter("aa")), decimal.Decimal(1) / 8)'
  expect(run(`import collections, decimal, heapq, math, re\n${check}\n${twice('return n')}`)).toEqual({ printed: '3.0 1 1 0.125', values: ['3', '4'] })
})

test('each case gets a new Solution, so what one remembers doesn’t spoil the next', () => {
  const inInit = 'class Solution:\n    def __init__(self):\n        self.seen = []\n    def twice(self, n):\n        self.seen.append(n)\n        return sum(self.seen)'
  expect(run(inInit).values).toEqual(['3', '4'])
  const cached = 'from functools import cache\nclass Solution:\n    def twice(self, n):\n        self.n = n\n        return self.go(0)\n    @cache\n    def go(self, i):\n        return self.n'
  expect(run(cached).values).toEqual(['3', '4'])
})

test('a student may use our names, and those of builtins', () => {
  const code = `list = str = int = range = isinstance = None\ndef _fmt(a, b): return a * b\ndef _main(): return 2\n${twice('return _fmt(n, _main())')}`
  expect(run(code).values).toEqual(['6', '8'])
})

test.each<[CType, string, string]>([
  ['int', '1234567 / 1', '1234567'],
  ['int', '2.9999999', '2.9999999'],
  ['int', '"5"', "'5'"],
  ['boolean', 'int(n > 0)', 'true'],
  ['boolean', '"true"', "'true'"],
  ['int[]', '(1, 2)', '[1,2]'],
  ['int[]', '{1: 2}.values()', '[2]'],
  ['int[]', '__import__("collections").deque([1])', '[1]'],
  ['int[]', '"[1,2]"', "'[1,2]'"],
  ['int[]', '["1"]', "['1']"],
  ['int[]', '{1, 2}', '{1, 2}'],
  ['int[][]', 'map(sorted, [[2, 1]])', '[[1,2]]'],
  ['string', '"a"', 'a'],
])('for %s, `return %s` counts as %s', (returns, value, text) => {
  expect(run(twice(`return ${value}`), returns).values[0]).toBe(text)
})

test('errors name the student’s own line, and none of ours', () => {
  expect(run(`# one\n${twice('if n > 3:', '    return n / 0', 'return n')}`).values).toEqual(['3', 'ZeroDivisionError: division by zero (line 5)'])
  const [kind, text] = run('x = 1\ndef broken(:\n  pass').problem!
  expect([kind, text]).toEqual(['compileError', expect.stringMatching(/^File "solution.py", line 2/)])
  const [, top] = run('x = 1\ny = 1 / 0').problem!
  expect(top).toMatch(/^File "solution.py", line 2/)
  expect(top).not.toContain('judge')
  expect(run('import numpy').problem![1]).toMatch(/line 1[^]*numpy[^]*packages such as numpy/)
})

test('text in the code comes through as typed, and printing without a new line hides no result', () => {
  const code = twice(String.raw`print("a\tb \\ é 漢 😀", '''"''', end=" ")`, 'return n')
  expect(run(code)).toEqual({ printed: 'a\tb \\ é 漢 😀 " \na\tb \\ é 漢 😀 " ', values: ['3', '4'] })
})
