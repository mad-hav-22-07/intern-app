import type { CType, Signature } from '../harness'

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

export function typescriptStarter(sig: Signature): string {
  const params = sig.params.map((p) => `${p.name}: ${TS_TYPE[p.type]}`).join(', ')
  return `function ${sig.name}(${params}): ${TS_TYPE[sig.returns]} {
  // your code here
  return ${TS_ZERO[sig.returns]}
}
`
}
