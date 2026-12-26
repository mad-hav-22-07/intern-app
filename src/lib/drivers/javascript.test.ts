import { expect, test } from 'vitest'
import { buildProgram, parseRun, type CType } from '../harness'

function run(code: string, returns: CType = 'int') {
  const lines = ['1', '3']
  const out: string[] = []
  const program = new Function('readline', 'print', buildProgram('javascript', { name: 'f', params: [{ name: 'n', type: 'int' }], returns }, code))
  program(() => lines.shift(), (line: string) => out.push(line))
  return parseRun(out.join('\n')).results.get(0)
}

test('a student may have a print or readline of their own', () => {
  expect(run('function print(x) { return x * 2 }\nvar readline = 1\nconst f = (n) => print(n) // done')).toMatchObject({ ok: true, value: '6' })
})

test('without the method, the case says so', () => {
  expect(run('var g = 1')).toMatchObject({ ok: false, value: 'f is not defined' })
})

test.each<[CType, string, string]>([
  ['int', '"5"', '"5"'],
  ['int', '5n', '5'],
  ['boolean', '1', 'true'],
  ['boolean', '"true"', '"true"'],
  ['int[]', 'new Int32Array([1, 2])', '[1,2]'],
  ['int[]', '"[1,2]"', '"[1,2]"'],
  ['int[][]', '[["1"]]', '[["1"]]'],
  ['string', '"a"', 'a'],
])('for %s, `return %s` counts as %s', (returns, value, text) => {
  expect(run(`var f = () => ${value}`, returns)?.value).toBe(text)
})
