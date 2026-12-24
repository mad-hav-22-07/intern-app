import { SPEC, type Lang } from './drivers'
import { MARK } from './drivers/shared'

export type { Lang } from './drivers'
export { LANGS, LANG_SPECS, SPEC, isLocal, CPP_STANDARDS, DEFAULT_CPP_STANDARD, compilerOptionsFor } from './drivers'
export type { CppStandard, LangSpec } from './drivers'

// The student writes a method, not a program. `buildProgram` wraps it in a driver that reads every case
// from stdin and prints one line per case. The lines are flushed one by one, so a run that hangs on case
// 6 still has verdicts for the first five.

export type CType = 'int' | 'double' | 'boolean' | 'string' | 'int[]' | 'string[]' | 'int[][]'

export type Param = { name: string; type: CType }

export type Signature = {
  /** The method the student implements, e.g. `twoSum`. */
  name: string
  params: Param[]
  returns: CType
}

export type Case = {
  args: unknown[]
  expected: unknown
  /** Withheld until submit. Visible cases are shown in the statement. */
  hidden?: boolean
  /** One line of "why", shown under a visible example. */
  note?: string
}

/** Both sides of a comparison are written this way, so the same array from any language is the same text. */
export function fmtValue(v: unknown): string {
  if (v === null || v === undefined) return 'null'
  if (Array.isArray(v)) return '[' + v.map(fmtValue).join(',') + ']'
  if (typeof v === 'boolean') return v ? 'true' : 'false'
  if (typeof v === 'string') return v
  return String(v)
}

/** How an argument is written in the statement and the testcase editor. */
export function fmtArg(v: unknown): string {
  return typeof v === 'string' ? JSON.stringify(v) : fmtValue(v)
}

/** `nums = [2,7,11,15], target = 9` */
export function fmtArgs(sig: Signature, args: unknown[]): string {
  return sig.params.map((p, i) => `${p.name} = ${fmtArg(args[i])}`).join(', ')
}

function encodeValue(type: CType, v: unknown, out: string[]) {
  switch (type) {
    case 'int':
    case 'double':
      out.push(String(v))
      break
    case 'boolean':
      out.push(v ? '1' : '0')
      break
    case 'string':
      out.push(String(v))
      break
    case 'int[]': {
      const a = (v as number[]) ?? []
      out.push(String(a.length))
      out.push(a.join(' '))
      break
    }
    case 'string[]': {
      const a = (v as string[]) ?? []
      out.push(String(a.length))
      for (const s of a) out.push(s)
      break
    }
    case 'int[][]': {
      const rows = (v as number[][]) ?? []
      out.push(String(rows.length))
      for (const r of rows) {
        out.push(String(r.length))
        out.push(r.join(' '))
      }
      break
    }
  }
}

/** The case count, then every argument of every case. Lines, because C++ has no JSON parser built in. */
export function encodeCases(sig: Signature, cases: Case[]): string {
  const out: string[] = [String(cases.length)]
  for (const c of cases) {
    sig.params.forEach((p, i) => encodeValue(p.type, c.args[i], out))
  }
  return out.join('\n') + '\n'
}

/** The student's code plus the driver, ready to compile and run. */
export function buildProgram(lang: Lang, sig: Signature, userCode: string): string {
  return SPEC[lang].build(sig, userCode)
}

/** The problem's own starter for a language, or one made from its signature. */
export function starterFor(
  problem: { signature: Signature; starter: Partial<Record<Lang, string>> },
  lang: Lang,
): string {
  return problem.starter[lang] ?? SPEC[lang].starter(problem.signature)
}

export type CaseResult = { ok: boolean; us: number; value: string }

/** Splits a run's stdout into the driver's line for each case and what the student printed. */
export function parseRun(raw: string): { stdout: string; results: Map<number, CaseResult> } {
  const results = new Map<number, CaseResult>()
  const rest: string[] = []

  for (const line of raw.replace(/\r\n?/g, '\n').split('\n')) {
    if (!line.startsWith(MARK)) {
      rest.push(line)
      continue
    }
    const body = line.slice(MARK.length)
    const a = body.indexOf('|')
    const b = body.indexOf('|', a + 1)
    const c = body.indexOf('|', b + 1)
    if (a < 0 || b < 0 || c < 0) continue
    const i = Number(body.slice(0, a))
    if (!Number.isInteger(i)) continue
    results.set(i, {
      ok: body.slice(a + 1, b) === '1',
      us: Number(body.slice(b + 1, c)) || 0,
      value: body.slice(c + 1),
    })
  }

  return { stdout: rest.join('\n').replace(/\n+$/, ''), results }
}

/** `1240` becomes `1.24 ms`. */
export function fmtMicros(us: number) {
  if (us >= 1_000_000) return `${(us / 1_000_000).toFixed(2)} s`
  return `${(us / 1000).toFixed(2)} ms`
}
