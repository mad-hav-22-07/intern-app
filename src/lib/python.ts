import engineUrl from 'pyodide/pyodide.asm.mjs?url'
import wasmUrl from 'pyodide/pyodide.asm.wasm?url'
import loaderUrl from 'pyodide/pyodide.mjs?url'
import libraryUrl from 'pyodide/python_stdlib.zip?url'
import type { RawRun } from './judge'
import type { FromPython, Job, Start } from './pythonWorker'
import PythonWorker from './pythonWorker?worker&inline'

// Pyodide, which is Python built as WebAssembly. Its files come from our own site at the first run. One worker is
// kept between runs, because starting one takes a second or more.

/** Unpacked, because that is what the browser counts. The test beside this compares them with the package. */
export const WASM_BYTES = 9_597_892
export const LIBRARY_BYTES = 2_545_550
/** What travels for all four files. */
export const DOWNLOAD_MB = 5.4

/** For the whole run. With a laptop slowed ten times, the slowest right answer took 0.5 s and starting Python 13 s. */
const LIMIT_MS = 10_000
const TICK_MS = 250
const SILENCE_MS = 30_000
const STARTING_MS = 60_000
/** WebAssembly never gives memory back, so after a run that needed more than this the worker is replaced. */
const KEEP_BELOW = 100 * 2 ** 20

/** What the student is waiting for. `percent` is of the download. */
type Stage = { at: 'download'; percent: number } | { at: 'start' } | { at: 'run' }
let stage: Stage = { at: 'run' }
const watchers = new Set<() => void>()
export const pythonStage = () => stage
export function watchPython(onChange: () => void) {
  watchers.add(onChange)
  return () => void watchers.delete(onChange)
}
function show(next: Stage) {
  stage = next
  for (const tell of watchers) tell()
}

const NEEDS = 'An iPhone or iPad needs iOS 16.4 or later. Other devices need Chrome or Edge 112, Firefox 114 or Safari 16.4, or later.'

/** Why this browser can't run Python, or null. Asked before anything is downloaded. */
export function whyNoPython({ userAgent, maxTouchPoints }: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> = navigator): string | null {
  // An iPad calls itself a Mac, and then only Safari's own version says which system it has.
  const [, major, minor] = (/(?:iPhone|iPad|iPod).*? OS (\d+)_(\d+)/.exec(userAgent) ??
    (maxTouchPoints > 1 ? /Macintosh.* Version\/(\d+)\.(\d+)/.exec(userAgent) : null) ?? []).map(Number)
  if (major === 18 && minor < 6) {
    return 'Python doesn’t work on iOS 18.0 to 18.5. Update to iOS 18.6 or later in Settings, General, Software Update.'
  }
  try {
    // The newest piece of JavaScript in Pyodide's files. Safari 16.4 and Chrome 94 were the first with it.
    new Function('class A { static {} }')
    if (typeof WebAssembly.compileStreaming === 'function') return null
  } catch {}
  return `This browser is too old to run Python. ${NEEDS}`
}

type Files = { wasm: WebAssembly.Module; library: Uint8Array<ArrayBuffer> }

/** The browser keeps these for good, so after a file with the wrong length the next try goes past what it kept. */
let cache: RequestCache = 'default'

/** Whatever arrived whole stays in the browser's cache, so another try asks only for the rest. */
async function download(): Promise<Files> {
  const stop = new AbortController()
  let silence: ReturnType<typeof setTimeout>
  const heard = () => {
    clearTimeout(silence)
    silence = setTimeout(() => stop.abort(), SILENCE_MS)
  }
  // Both are about half of what travels.
  const done = [0, 0]
  const ask = async (url: string) => {
    const reply = await fetch(url, { signal: stop.signal, cache })
    if (!reply.ok) throw new Error(`${url} answered ${reply.status}`)
    return reply
  }
  const get = async (url: string, i: number, bytes: number) => {
    const reply = await ask(url)
    let seen = 0
    const counted = reply.body!.pipeThrough(
      new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
        transform(piece, out) {
          heard()
          seen += piece.length
          done[i] = Math.min(seen / bytes, 1)
          show({ at: 'download', percent: Math.floor(50 * (done[0] + done[1])) })
          out.enqueue(piece)
        },
        flush() {
          if (seen === bytes) return
          cache = 'reload'
          throw new Error(`${url} has ${seen} bytes`)
        },
      }),
    )
    return new Response(counted, { headers: { 'content-type': 'application/wasm' } })
  }

  show({ at: 'download', percent: 0 })
  heard()
  try {
    const [wasm, library] = await Promise.all([
      WebAssembly.compileStreaming(get(wasmUrl, 0, WASM_BYTES)),
      get(libraryUrl, 1, LIBRARY_BYTES).then((reply) => reply.arrayBuffer()),
      // The worker imports these two, from the browser's cache. Here a refused one is noticed and asked for again.
      ...[loaderUrl, engineUrl].map((url) => ask(url).then((reply) => reply.text())),
    ])
    cache = 'default'
    return { wasm, library: new Uint8Array(library) }
  } finally {
    clearTimeout(silence!)
    stop.abort()
  }
}

let files: Promise<Files> | null = null
let running: Promise<Worker> | null = null

const absolute = (url: string) => new URL(url, location.href).href

async function start(): Promise<Worker> {
  files ??= download()
  const mine = await files.catch((error) => {
    files = null
    throw error
  })
  show({ at: 'start' })
  const worker = new PythonWorker()
  return new Promise((resolve, reject) => {
    const fail = (why: string) => {
      clearTimeout(timer)
      worker.terminate()
      reject(new Error(why))
    }
    const timer = setTimeout(() => fail('Python did not start in time'), STARTING_MS)
    worker.onerror = (e) => fail(e.message)
    worker.onmessage = ({ data }: MessageEvent<FromPython>) => {
      if (data.t === 'broken') return fail(data.v)
      clearTimeout(timer)
      resolve(worker)
    }
    // Inside the worker an address needs its site, because the worker itself comes from a Blob.
    worker.postMessage({ loader: absolute(loaderUrl), engine: absolute(engineUrl), ...mine } satisfies Start)
  })
}

const getWorker = () =>
  (running ??= start().catch((error) => {
    running = null
    throw error
  }))

function ask(worker: Worker, job: Job): Promise<RawRun> {
  return new Promise((resolve) => {
    const out: string[] = []
    const finish = (extra: Omit<RawRun, 'stdout'>, keep = false) => {
      clearInterval(clock)
      if (!keep) {
        worker.terminate()
        running = null
        // Ready again before the next Run. If this fails, that Run tries once more and says why.
        void getWorker().catch(() => {})
      }
      resolve({ stdout: out.join('\n'), ...extra })
    }

    // While a phone is locked the worker stands still. That is one long gap between ticks, and counts as one second.
    let left = LIMIT_MS
    let before = performance.now()
    const clock = setInterval(() => {
      const now = performance.now()
      left -= Math.min(now - before, 1000)
      before = now
      if (left <= 0) finish({ timedOut: true })
    }, TICK_MS)

    const broke = () =>
      finish({ runtimeError: 'Python itself stopped. That usually means calls nested too deep, or too much memory.' })
    worker.onerror = broke
    worker.onmessage = ({ data }: MessageEvent<FromPython>) => {
      if (data.t === 'o') out.push(data.v)
      else if (data.t === 'd') finish({ runtimeError: data.error, compileError: data.compileError }, data.heap < KEEP_BELOW)
      else broke()
    }
    worker.postMessage(job)
  })
}

async function runNow(job: Job): Promise<RawRun> {
  const why = whyNoPython()
  if (why) return { stdout: '', judgeDown: `${why} JavaScript works.` }
  let worker: Worker
  try {
    worker = await getWorker()
  } catch (error) {
    console.error(error)
    if (files) return { stdout: '', judgeDown: `Python didn’t start. Press Run to try again. If it still doesn’t, update this browser. ${NEEDS}` }
    const next = navigator.onLine ? 'Press Run to try again.' : 'You are offline. Press Run again once you are back.'
    return { stdout: '', judgeDown: `Python didn’t finish downloading. ${next}` }
  }
  show({ at: 'run' })
  return ask(worker, job)
}

let last: Promise<unknown> = Promise.resolve()

/** One at a time, because a student can leave a run that hasn't ended and start another. */
export function runPython(program: string, stdin: string): Promise<RawRun> {
  const mine = last.then(() => runNow({ program, stdin }))
  last = mine
  return mine
}
