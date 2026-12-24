import type { CType, Signature } from '../harness'
import { MARK, callArgs, readArgs } from './shared'

const TS_TYPE: Record<CType, string> = {
  int: 'number',
  double: 'number',
  boolean: 'boolean',
  string: 'string',
  'int[]': 'number[]',
  'string[]': 'string[]',
  'int[][]': 'number[][]',
}

const TS_ZERO: Record<CType, string> = {
  int: '0',
  double: '0',
  boolean: 'false',
  string: "''",
  'int[]': '[]',
  'string[]': '[]',
  'int[][]': '[]',
}

/**
 * `@ts-nocheck` because the judge has no Node types and won't run a program with a type error. Without it,
 * half-finished code would get a compile error instead of results.
 */
export function typescriptDriver(sig: Signature, user: string): string {
  return `// @ts-nocheck

${user}

const _lines: string[] = require('fs').readFileSync(0, 'utf8').split('\\n')
let _li = 0
function _rl(): string {
  let s = _lines[_li++] ?? ''
  if (s.endsWith('\\r')) s = s.slice(0, -1)
  return s
}
function _rint(): number { return parseInt(_rl().trim(), 10) }
function _rdbl(): number { return parseFloat(_rl().trim()) }
function _rbool(): boolean { return _rl().trim() === '1' }
function _rstr(): string { return _rl() }
function _rints(): number[] {
  const n = _rint()
  const l = _rl().trim()
  return n && l ? l.split(/\\s+/).map(Number) : []
}
function _rstrs(): string[] {
  const n = _rint()
  const a: string[] = []
  for (let i = 0; i < n; i++) a.push(_rl())
  return a
}
function _rintss(): number[][] {
  const r = _rint()
  const a: number[][] = []
  for (let i = 0; i < r; i++) a.push(_rints())
  return a
}
function _fmt(v: any): string {
  if (v === null || v === undefined) return 'null'
  if (Array.isArray(v)) return '[' + v.map(_fmt).join(',') + ']'
  if (typeof v === 'boolean') return v ? 'true' : 'false'
  return String(v)
}

const _t = _rint()
for (let _i = 0; _i < _t; _i++) {
${readArgs(sig, (n, c) => `  const ${n} = ${c}`)}
  const _t0 = process.hrtime.bigint()
  try {
    const _r = ${sig.name}(${callArgs(sig)})
    const _us = Number((process.hrtime.bigint() - _t0) / 1000n)
    console.log('${MARK}' + _i + '|1|' + _us + '|' + _fmt(_r))
  } catch (_e: any) {
    const _us = Number((process.hrtime.bigint() - _t0) / 1000n)
    const _m = String((_e && _e.message) || _e).replace(/\\n/g, ' ')
    console.log('${MARK}' + _i + '|0|' + _us + '|' + _m)
  }
}
`
}

export function typescriptStarter(sig: Signature): string {
  const params = sig.params.map((p) => `${p.name}: ${TS_TYPE[p.type]}`).join(', ')
  return `function ${sig.name}(${params}): ${TS_TYPE[sig.returns]} {
  // your code here
  return ${TS_ZERO[sig.returns]}
}
`
}

/** Judge0's ids, newest first. `scripts/verify-driver.mts` reads them too. */
export const typescriptJudge0 = [101, 94, 74]
