import type { CType, Signature } from '../harness'

// A driver is the program around the student's method. It reads the arguments, times each call and prints
// one line per case.

/** Marks a driver line. Anything else on stdout belongs to the student. */
export const MARK = '~#~'

/** What reads each type from stdin. Every driver defines all seven under these names. */
export const READ: Record<CType, string> = {
  int: '_rint()',
  double: '_rdbl()',
  boolean: '_rbool()',
  string: '_rstr()',
  'int[]': '_rints()',
  'string[]': '_rstrs()',
  'int[][]': '_rintss()',
}

export const argName = (i: number) => `_a${i}`

export const readArgs = (sig: Signature, decl: (name: string, call: string) => string) =>
  sig.params.map((p, i) => decl(argName(i), READ[p.type])).join('\n')

export const callArgs = (sig: Signature) => sig.params.map((_, i) => argName(i)).join(', ')
