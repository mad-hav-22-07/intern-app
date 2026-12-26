import { readFileSync, statSync } from 'node:fs'
import { loadPyodide } from 'pyodide'
import { beforeAll, expect, test } from 'vitest'
import { buildProgram, parseRun, type Signature } from './harness'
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
let run: (code: string) => { printed: string; values: string[]; problem?: [string, string] }

beforeAll(async () => {
  const python = await loadPyodide()
  python.runPython(RUNNER)
  const start = python.globals.get('_run')
  run = (code) => {
    let raw = ''
    python.setStdout({ write: (bytes) => ((raw += new TextDecoder().decode(bytes)), bytes.length) })
    const problem = start(buildProgram('python', sig, code), '2\n3\n4\n')?.toJs()
    const { stdout, results } = parseRun(raw)
    return { printed: stdout, values: [...results.values()].map((r) => r.value), problem }
  }
}, 60_000)

test('nothing a run leaves behind reaches the next one', () => {
  run(`import builtins, sys\nleft = 1\nbuiltins.sorted = None\nbuiltins.also = 1\nsys.setrecursionlimit(50)\n${twice('return n')}`)
  const check = 'print("left" in globals(), "also" in dir(__builtins__), sorted([2, 1]), sys.getrecursionlimit() > 500)'
  expect(run(`import sys\n${check}\n${twice('return n * 2')}`)).toEqual({ printed: 'False False [1, 2] True', values: ['6', '8'] })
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
