import type { loadPyodide } from 'pyodide'
import { MARK } from './drivers/shared'
import { RUNNER, type Ending } from './pythonRun'

// Python itself, on a thread of its own. The page sends the files, so nothing here needs the network.

export type Start = { loader: string; engine: string; wasm: WebAssembly.Module; library: Uint8Array<ArrayBuffer> }
export type Job = { program: string; stdin: string }
export type FromPython = { t: 'ready' } | { t: 'o'; v: string } | ({ t: 'd'; heap: number } & Ending) | { t: 'broken'; v: string }

/** Python then raises MemoryError. Without a limit it takes up to 4 GB, and a phone closes the page long before. */
const MAX_HEAP = 256 * 2 ** 20
const MAX_PRINTED = 100_000
const PAGE = 2 ** 16
/** Pyodide starts only if this fits it. The test beside this compares it with the package. */
export const ABOUT = { abi_version: '2026_0', arch: 'wasm32', platform: 'emscripten_5_0_3', version: '314.0.8', python: '3.14.2' } as const

const scope = self
const post = scope.postMessage.bind(scope) as (message: FromPython) => void

/** All that stays of the browser once Python is running: JavaScript's own names, and what Python calls. */
const KEPT = new Set(
  ('Object Function Array Number parseFloat parseInt Infinity NaN undefined Boolean String Symbol Date Promise RegExp Error ' +
    'AggregateError EvalError RangeError ReferenceError SyntaxError TypeError URIError globalThis JSON Math Intl ArrayBuffer ' +
    'Atomics Uint8Array Int8Array Uint16Array Int16Array Uint32Array Int32Array Float32Array Float64Array Uint8ClampedArray ' +
    'BigUint64Array BigInt64Array DataView Map BigInt Set WeakMap WeakSet WeakRef Proxy Reflect FinalizationRegistry ' +
    'decodeURI decodeURIComponent encodeURI encodeURIComponent escape unescape eval isFinite isNaN constructor WebAssembly ' +
    'self performance crypto console setTimeout clearTimeout TextDecoder TextEncoder').split(' '),
)

/** Python can call JavaScript, so this takes away the network, storage and messages to other tabs. */
function takeAway() {
  for (let holder: object = scope; holder !== Object.prototype; holder = Object.getPrototypeOf(holder)) {
    for (const name of Object.getOwnPropertyNames(holder)) {
      if (!KEPT.has(name)) Reflect.deleteProperty(holder, name)
    }
  }
}

function limitMemory() {
  const { grow } = WebAssembly.Memory.prototype
  WebAssembly.Memory.prototype.grow = function (pages) {
    if (this.buffer.byteLength + pages * PAGE > MAX_HEAP) throw new RangeError('Too much memory')
    return grow.call(this, pages)
  }
}

const decoder = new TextDecoder()
let unfinished = ''
let printed = 0

/** Sends results as they come, and only the start of what the student prints. */
function write(bytes: Uint8Array) {
  const lines = (unfinished + decoder.decode(bytes, { stream: true })).split('\n')
  unfinished = lines.pop()!
  if (!unfinished.startsWith(MARK)) unfinished = unfinished.slice(0, MAX_PRINTED)
  const kept = lines.filter((line) => {
    if (line.startsWith(MARK)) return true
    const fits = printed < MAX_PRINTED
    printed += line.length + 1
    return fits
  })
  if (kept.length) post({ t: 'o', v: kept.join('\n') })
  return bytes.length
}

async function start({ loader, engine, wasm, library }: Start) {
  // Pyodide asks for its two large files by address. These answer with what the page has sent.
  scope.fetch = async (address) => new Response(String(address).endsWith('.zip') ? library : null)
  WebAssembly.instantiateStreaming = async (_, imports) => ({ module: wasm, instance: await WebAssembly.instantiate(wasm, imports) })
  limitMemory()

  const { loadPyodide: load } = (await import(/* @vite-ignore */ loader)) as { loadPyodide: typeof loadPyodide }
  const { default: createPyodideModule } = await import(/* @vite-ignore */ engine)
  const python = await load({
    createPyodideModule,
    indexURL: scope.location.origin,
    stdLibURL: `${scope.location.origin}/library.zip`,
    // No packages, so a student who imports one gets Python's own message.
    lockFileContents: { info: ABOUT, packages: {} },
    enableRunUntilComplete: false,
  })
  python.setStdout({ write })
  python.setStderr({ write })
  python.runPython(RUNNER)
  takeAway()

  const run = python.globals.get('_run')
  // Read after each run, because it is replaced when it grows.
  const memory = (python as unknown as { _module: { HEAPU8: Uint8Array } })._module
  return ({ program, stdin }: Job) => {
    unfinished = ''
    printed = 0
    const problem = run(program, stdin)
    const [kind, text]: [keyof Ending, string] | [] = problem?.toJs() ?? []
    problem?.destroy()
    if (unfinished) write(new TextEncoder().encode('\n'))
    post({ t: 'd', heap: memory.HEAPU8.length, ...(kind && { [kind]: text }) })
  }
}

let run: ((job: Job) => void) | undefined

scope.onmessage = async ({ data }: MessageEvent<Start | Job>) => {
  try {
    if ('program' in data) run!(data)
    else {
      run = await start(data)
      post({ t: 'ready' })
    }
  } catch (error) {
    // Python can't be used again after this. The page starts another.
    post({ t: 'broken', v: String(error) })
  }
}
