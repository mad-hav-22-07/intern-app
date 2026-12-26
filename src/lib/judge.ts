import {
  buildProgram,
  compilerOptionsFor,
  encodeCases,
  fmtValue,
  parseRun,
  RUN_HERE,
  SPEC,
  type Case,
  type CppStandard,
  type Lang,
  type Signature,
} from './harness'
import { DEFAULT_CPP_STANDARD } from './drivers'
import { MARK } from './drivers/shared'
import { compileTypeScript } from './compileTypeScript'
import { runPython } from './python'

// Python, JavaScript and TypeScript run in Web Workers in this tab. The other languages go to a Judge0 server.
// When that server fails, the result is `judge-down` and never a wrong answer.

export type Verdict =
  | 'pending'
  | 'running'
  | 'accepted'
  | 'ran'
  | 'wrong'
  | 'error'
  | 'timeout'
  | 'skipped'
  | 'judge-down'

export type CaseOutcome = {
  verdict: Verdict
  args: unknown[]
  /** Canonical text of what the function returned. */
  output: string
  /** Canonical text of what it should have returned. */
  expected: string
  /** Microseconds spent inside the student's function, not the process. */
  us: number
  hidden: boolean
  /** False for a case the student typed themselves, which has no known answer. */
  compared: boolean
  /** Exception text, when the case threw. */
  message?: string
}

export type RunReport = {
  cases: CaseOutcome[]
  /** The student's own printing, kept apart from the driver's protocol lines. */
  stdout: string
  /** Compiler output, when the program did not build. */
  compileError?: string
  /** Set when the judge itself failed. Never counted against the student. */
  judgeDown?: string
}

const LOCAL_TIMEOUT_MS = 6_000
const REMOTE_TIMEOUT_MS = 30_000
const LANGUAGES_TIMEOUT_MS = 5_000

const SERVICE = 'The outside service that runs code'
const LATER = 'We don’t know when it will be back.'

const JUDGE_URL = (import.meta.env.VITE_JUDGE0_URL || 'https://ce.judge0.com').replace(/\/+$/, '')

/** Characters, of what is printed and of any one result. More of either would freeze the page. */
const MAX_PRINTED = 100_000
/** Far more than any problem has cases. */
const MAX_RESULTS = 200

/** What student code may use. The browser's own things are taken away: the network, storage and other tabs. */
const KEPT =
  'Object Function Array Number Boolean String Symbol Date Promise RegExp Error AggregateError EvalError RangeError ReferenceError ' +
  'SyntaxError TypeError URIError JSON Math Intl ArrayBuffer Uint8Array Int8Array Uint16Array Int16Array Uint32Array Int32Array ' +
  'Float32Array Float64Array Uint8ClampedArray BigUint64Array BigInt64Array DataView Map BigInt Set WeakMap WeakSet WeakRef Proxy ' +
  'Reflect FinalizationRegistry Iterator Atomics Infinity NaN undefined globalThis self eval isFinite isNaN parseFloat parseInt ' +
  'decodeURI decodeURIComponent encodeURI encodeURIComponent escape unescape performance crypto structuredClone queueMicrotask ' +
  'setTimeout clearTimeout setInterval clearInterval TextEncoder TextDecoder atob btoa'

// A string, so the bundler can't move it to a file that fails to load from a Blob URL. Each line is
// posted as it is printed, so a run that hangs still has a verdict for the cases before it.
const WORKER_SRC = `
self.onmessage = function (e) {
  var post = self.postMessage.bind(self)
  var code = e.data.code
  var stdin = String(e.data.input == null ? '' : e.data.input).replace(/\\r\\n?/g, '\\n')
  var lines = stdin.split('\\n')
  var ptr = 0
  var printed = 0
  var results = 0

  function readline() { return ptr < lines.length ? lines[ptr++] : '' }
  function print() {
    var parts = []
    for (var i = 0; i < arguments.length; i++) parts.push(String(arguments[i]))
    var line = parts.join(' ').slice(0, ${MAX_PRINTED})
    if (line.indexOf('${MARK}') === 0) {
      if (results++ >= ${MAX_RESULTS}) return
    } else {
      if (printed >= ${MAX_PRINTED}) return
      printed += line.length + 1
    }
    post({ t: 'o', v: line })
  }
  var shimConsole = { log: print, info: print, warn: print, error: print, debug: print }

  var kept = '${KEPT}'.split(' ')
  for (var holder = self; holder !== Object.prototype; holder = Object.getPrototypeOf(holder)) {
    Object.getOwnPropertyNames(holder).forEach(function (name) {
      if (kept.indexOf(name) < 0) Reflect.deleteProperty(holder, name)
    })
  }

  try {
    // A Function body, so the student's code and the driver share one scope.
    var fn = new Function('readline', 'print', 'console', code)
    fn(readline, print, shimConsole)
    post({ t: 'd' })
  } catch (err) {
    post({
      t: 'e',
      v: String((err && err.stack) || err).slice(0, ${MAX_PRINTED}).split('\\n').slice(0, 3).join('\\n'),
    })
  }
}
`

let workerUrl: string | null = null
function getWorkerUrl() {
  if (!workerUrl) workerUrl = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }))
  return workerUrl
}

export type RawRun = { stdout: string; runtimeError?: string; timedOut?: boolean; judgeDown?: string; compileError?: string }

function runLocal(program: string, stdin: string): Promise<RawRun> {
  return new Promise((resolve) => {
    let worker: Worker
    try {
      worker = new Worker(getWorkerUrl())
    } catch (err) {
      resolve({ stdout: '', judgeDown: `Could not start the sandbox: ${String(err)}` })
      return
    }

    const out: string[] = []
    const done = (extra: Omit<RawRun, 'stdout'>) => {
      clearTimeout(timer)
      worker.terminate()
      resolve({ stdout: out.join('\n'), ...extra })
    }

    // The only way out of `while (true) {}` is to kill the thread it runs on.
    const timer = setTimeout(() => done({ timedOut: true }), LOCAL_TIMEOUT_MS)

    worker.onmessage = (e: MessageEvent) => {
      const d = e.data as { t: 'o' | 'd' | 'e'; v?: string }
      if (d.t === 'o') out.push(d.v ?? '')
      else if (d.t === 'd') done({})
      else done({ runtimeError: d.v || 'Unknown error' })
    }
    worker.onerror = (e) => done({ runtimeError: e.message || 'Worker error' })

    worker.postMessage({ code: program, input: stdin })
  })
}

/** What the service did last. Null until something was sent to it. */
let service: { down: boolean; at: number } | null = null
const watchers = new Set<() => void>()

export const lastSeen = () => service
export function watchService(onChange: () => void) {
  watchers.add(onChange)
  return () => void watchers.delete(onChange)
}
function note(down: boolean) {
  service = { down, at: Date.now() }
  for (const tell of watchers) tell()
}

/** Runs one line of our own Python there, because the service can list its languages while it refuses every program. */
export const askService = () => runRemote([109, 100, 92, 71], 'print(1)')

let languageIds: Promise<Set<number>> | null = null

/** Ids differ between Judge0 servers, so this picks the first of ours that the server lists. */
async function pickLanguage(candidates: readonly number[]): Promise<number> {
  try {
    languageIds ??= fetch(`${JUDGE_URL}/languages`, { signal: AbortSignal.timeout(LANGUAGES_TIMEOUT_MS) })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((list: { id: number }[]) => new Set(list.map((l) => l.id)))
    const available = await languageIds
    return candidates.find((id) => available.has(id)) ?? candidates[0]
  } catch {
    languageIds = null
    return candidates[0]
  }
}

type Judge0Reply = {
  stdout: string | null
  stderr: string | null
  compile_output: string | null
  message: string | null
  status: { id: number; description: string }
}

/** Runs one program on the Judge0 server. The ids are for the same language, newest first. */
export async function runRemote(
  ids: readonly number[],
  source: string,
  options: { stdin?: string; compiler_options?: string } = {},
): Promise<RawRun> {
  const language_id = await pickLanguage(ids)
  try {
    const res = await fetch(`${JUDGE_URL}/submissions?base64_encoded=false&wait=true`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(REMOTE_TIMEOUT_MS),
      body: JSON.stringify({ language_id, source_code: source, ...options }),
    })

    if (res.status === 429) return { stdout: '', judgeDown: `${SERVICE} is busy. Try again in a few seconds.` }
    if (!res.ok) {
      note(true)
      return { stdout: '', judgeDown: `${SERVICE} is down (error ${res.status}). ${LATER}` }
    }

    const d = (await res.json()) as Judge0Reply
    const stdout = d.stdout ?? ''
    const id = d.status?.id ?? 13
    const ran = id >= 3 && id <= 12
    note(!ran)

    if (id === 6) return { stdout: '', compileError: d.compile_output || 'Compilation failed.' }
    if (id === 5) return { stdout, timedOut: true }
    if (id >= 7 && id <= 12) {
      return { stdout, runtimeError: d.stderr || d.message || d.status.description }
    }
    if (!ran) {
      return { stdout, judgeDown: `${SERVICE} failed (${d.message || d.status?.description || 'no reason given'}). ${LATER}` }
    }
    return { stdout }
  } catch (err) {
    if (!navigator.onLine) return { stdout: '', judgeDown: 'You are offline, so this could not reach the outside service that runs code.' }
    note(true)
    const late = err instanceof DOMException && err.name === 'TimeoutError'
    return {
      stdout: '',
      judgeDown: `${SERVICE} ${late ? 'didn’t answer in 30 seconds, so it is probably down' : 'is down'}. ${LATER}`,
    }
  }
}

/** Runs every case in one go, because each run on the judge takes seconds. Gives a verdict per case. */
export async function runCases(
  lang: Lang,
  userCode: string,
  sig: Signature,
  cases: Case[],
  cppStandard: CppStandard = DEFAULT_CPP_STANDARD,
): Promise<RunReport> {
  const stdin = encodeCases(sig, cases)
  const ids = SPEC[lang].judge0
  const code = lang === 'typescript' ? await compileTypeScript(userCode) : { js: userCode }
  let raw: RawRun
  if ('js' in code) {
    const program = buildProgram(lang, sig, code.js)
    raw = ids
      ? await runRemote(ids, program, { stdin, compiler_options: compilerOptionsFor(lang, cppStandard) })
      : await (lang === 'python' ? runPython : runLocal)(program, stdin)
  } else raw = { stdout: '', ...code }

  const isCompared = (i: number) => cases[i].expected !== undefined

  const blank = (verdict: Verdict, i: number, message?: string): CaseOutcome => ({
    verdict,
    args: cases[i].args,
    output: '',
    expected: isCompared(i) ? fmtValue(cases[i].expected) : '',
    us: 0,
    hidden: !!cases[i].hidden,
    compared: isCompared(i),
    message,
  })

  if (raw.judgeDown) {
    const judgeDown = ids ? `${raw.judgeDown} ${RUN_HERE} still work, because they run in this browser.` : raw.judgeDown
    return { cases: cases.map((_, i) => blank('judge-down', i)), stdout: '', judgeDown }
  }
  if (raw.compileError) {
    return {
      cases: cases.map((_, i) => blank('error', i)),
      stdout: '',
      compileError: raw.compileError.trim(),
    }
  }

  const { stdout, results } = parseRun(raw.stdout)

  // The first case with no line is where the program died. The ones after it never ran.
  let blamed = false
  const out: CaseOutcome[] = cases.map((c, i) => {
    const r = results.get(i)
    if (!r) {
      if (blamed) return blank('skipped', i)
      blamed = true
      if (raw.timedOut) return blank('timeout', i, 'Your solution did not finish this case in time.')
      return blank('error', i, raw.runtimeError || 'The program stopped before this case produced a result.')
    }
    const compared = isCompared(i)
    const expected = compared ? fmtValue(c.expected) : ''
    if (!r.ok) {
      return { verdict: 'error', args: c.args, output: '', expected, us: r.us, hidden: !!c.hidden, compared, message: r.value }
    }
    return {
      // A case with no known answer only has to run; it cannot be right or wrong.
      verdict: !compared ? 'ran' : r.value === expected ? 'accepted' : 'wrong',
      args: c.args,
      output: r.value,
      expected,
      us: r.us,
      hidden: !!c.hidden,
      compared,
    }
  })

  return { cases: out, stdout }
}
