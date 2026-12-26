import type { Signature } from '../harness'
import { pythonDriver } from './python'
import { javascriptDriver } from './javascript'
import { cppDriver } from './cpp'
import { javaDriver } from './java'
import { goDriver, goJudge0, goStarter } from './go'
import { typescriptStarter } from './typescript'
import { csharpDriver, csharpJudge0, csharpStarter } from './csharp'
import { rustDriver, rustJudge0, rustStarter } from './rust'

/** To add a language, write `drivers/<lang>.ts` and add it to `LANG_SPECS`. `Lang` comes from that list. */

export type LangSpec = {
  id: string
  label: string
  /** Judge0's ids for it, newest first, as servers number them differently. Left out if it runs in the tab. */
  judge0?: number[]
  /** Passed to Judge0 as `compiler_options`. This is how C++ picks a standard. */
  compilerOptions?: string
  /** Which highlighter family the editor should use. */
  highlightAs?: 'c-like' | 'python' | 'javascript'
  /** Extra words the editor should colour, on top of the family's list. */
  keywords?: string
  build: (sig: Signature, userCode: string) => string
  /** Used when a problem has no starter of its own for this language. */
  starter: (sig: Signature) => string
}

const PY_TYPE: Record<string, string> = {
  int: 'int', double: 'float', boolean: 'bool', string: 'str',
  'int[]': 'List[int]', 'string[]': 'List[str]', 'int[][]': 'List[List[int]]',
}
const PY_ZERO: Record<string, string> = {
  int: '0', double: '0.0', boolean: 'False', string: "''",
  'int[]': '[]', 'string[]': '[]', 'int[][]': '[]',
}

const CPP_TYPE: Record<string, string> = {
  int: 'int', double: 'double', boolean: 'bool', string: 'string',
  'int[]': 'vector<int>&', 'string[]': 'vector<string>&', 'int[][]': 'vector<vector<int>>&',
}
const CPP_RET: Record<string, string> = {
  int: 'int', double: 'double', boolean: 'bool', string: 'string',
  'int[]': 'vector<int>', 'string[]': 'vector<string>', 'int[][]': 'vector<vector<int>>',
}
const CPP_ZERO: Record<string, string> = {
  int: '0', double: '0.0', boolean: 'false', string: '""',
  'int[]': '{}', 'string[]': '{}', 'int[][]': '{}',
}

const JAVA_TYPE: Record<string, string> = {
  int: 'int', double: 'double', boolean: 'boolean', string: 'String',
  'int[]': 'int[]', 'string[]': 'String[]', 'int[][]': 'int[][]',
}
const JAVA_ZERO: Record<string, string> = {
  int: '0', double: '0.0', boolean: 'false', string: '""',
  'int[]': 'new int[0]', 'string[]': 'new String[0]', 'int[][]': 'new int[0][0]',
}

const JS_DOC: Record<string, string> = {
  int: 'number', double: 'number', boolean: 'boolean', string: 'string',
  'int[]': 'number[]', 'string[]': 'string[]', 'int[][]': 'number[][]',
}
const JS_ZERO: Record<string, string> = {
  int: '0', double: '0', boolean: 'false', string: "''",
  'int[]': '[]', 'string[]': '[]', 'int[][]': '[]',
}

const params = (sig: Signature) => sig.params.map((p) => p.name).join(', ')

export const LANG_SPECS = [
  {
    id: 'python',
    label: 'Python 3',
    // No judge0 entry: Python runs in this browser, in src/lib/python.ts.
    highlightAs: 'python',
    build: pythonDriver,
    starter: (sig) =>
      `from typing import List\n\nclass Solution:\n    def ${sig.name}(self, ${sig.params
        .map((p) => `${p.name}: ${PY_TYPE[p.type]}`)
        .join(', ')}) -> ${PY_TYPE[sig.returns]}:\n        # your code here\n        return ${PY_ZERO[sig.returns]}\n`,
  },
  {
    id: 'cpp',
    label: 'C++',
    judge0: [105, 54, 53, 52, 76],
    compilerOptions: '-std=c++17 -O2',
    highlightAs: 'c-like',
    build: cppDriver,
    starter: (sig) =>
      `class Solution {\npublic:\n    ${CPP_RET[sig.returns]} ${sig.name}(${sig.params
        .map((p) => `${CPP_TYPE[p.type]} ${p.name}`)
        .join(', ')}) {\n        // your code here\n        return ${CPP_ZERO[sig.returns]};\n    }\n};\n`,
  },
  {
    id: 'java',
    label: 'Java',
    judge0: [91, 62],
    highlightAs: 'c-like',
    build: javaDriver,
    starter: (sig) =>
      `class Solution {\n    public ${JAVA_TYPE[sig.returns]} ${sig.name}(${sig.params
        .map((p) => `${JAVA_TYPE[p.type]} ${p.name}`)
        .join(', ')}) {\n        // your code here\n        return ${JAVA_ZERO[sig.returns]};\n    }\n}\n`,
  },
  {
    id: 'javascript',
    label: 'JavaScript',
    highlightAs: 'javascript',
    build: javascriptDriver,
    starter: (sig) =>
      `/**\n${sig.params.map((p) => ` * @param {${JS_DOC[p.type]}} ${p.name}\n`).join('')} * @return {${JS_DOC[sig.returns]}}\n */\nvar ${sig.name} = function (${params(sig)}) {\n  // your code here\n  return ${JS_ZERO[sig.returns]}\n}\n`,
  },
  {
    id: 'go',
    label: 'Go',
    judge0: goJudge0,
    highlightAs: 'c-like',
    keywords: 'chan defer func go interface map package range select struct type var nil make append len cap copy panic recover string int64 float64 bool error',
    build: goDriver,
    starter: goStarter,
  },
  {
    id: 'typescript',
    label: 'TypeScript',
    highlightAs: 'javascript',
    // Wrapped after its types are off. See `compileTypeScript.ts`.
    build: javascriptDriver,
    starter: typescriptStarter,
  },
  {
    id: 'rust',
    label: 'Rust',
    judge0: rustJudge0,
    highlightAs: 'c-like',
    keywords: 'fn let mut impl trait struct enum match pub use crate mod self Self where dyn ref move as unsafe Vec String Option Some None Result Ok Err i32 i64 u32 u64 f64 usize bool str println vec iter collect unwrap',
    build: rustDriver,
    starter: rustStarter,
  },
  {
    id: 'csharp',
    label: 'C#',
    judge0: csharpJudge0,
    highlightAs: 'c-like',
    keywords: 'using namespace public private protected internal static readonly sealed override virtual abstract partial var new class struct interface enum delegate event foreach in out ref params base this null true false string int long double bool decimal object List Dictionary HashSet Array Math Console WriteLine',
    build: csharpDriver,
    starter: csharpStarter,
  },
] as const satisfies readonly LangSpec[]

export type Lang = (typeof LANG_SPECS)[number]['id']

export const SPEC: Record<Lang, LangSpec> = Object.fromEntries(
  LANG_SPECS.map((s) => [s.id, s]),
) as Record<Lang, LangSpec>

export const LANGS: { id: Lang; label: string }[] = LANG_SPECS.map((s) => ({
  id: s.id,
  label: s.label,
}))

/** Runs in the tab, without the judge. */
export const isLocal = (lang: Lang) => !SPEC[lang].judge0

const names = (local: boolean) =>
  new Intl.ListFormat('en-GB').format(LANGS.filter((l) => isLocal(l.id) === local).map((l) => l.label))
export const RUN_HERE = names(true)
export const NEED_SERVICE = names(false)

/** One compiler with different flags, so changing the standard keeps the student's code. */
export const CPP_STANDARDS = [
  { id: 'c++17', label: 'C++17', options: '-std=c++17 -O2' },
  { id: 'c++20', label: 'C++20', options: '-std=c++20 -O2' },
  { id: 'c++23', label: 'C++23', options: '-std=c++23 -O2' },
] as const

export type CppStandard = (typeof CPP_STANDARDS)[number]['id']

export const DEFAULT_CPP_STANDARD: CppStandard = 'c++17'

/** The flags to send for a run, given the language and the chosen C++ standard. */
export function compilerOptionsFor(lang: Lang, cppStandard: CppStandard): string | undefined {
  if (lang !== 'cpp') return SPEC[lang].compilerOptions
  return CPP_STANDARDS.find((s) => s.id === cppStandard)?.options ?? SPEC.cpp.compilerOptions
}
