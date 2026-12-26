/** Long enough for the largest engine on a slow phone. Student code can't run while it loads. */
const LOAD_LIMIT_MS = 60_000

export type EngineReply<T> = { answer: T } | { stopped: 'loading' | 'time' | 'crash' }

/**
 * Loads one of the site's own worker files, asks it one question and ends it. The file posts `'ready'` once it has
 * loaded, so a slow download never counts against the time limit, and then its answer.
 */
export function askEngine<T>(file: string, question: unknown, limitMs: number): Promise<EngineReply<T>> {
  return new Promise((resolve) => {
    // The security policy allows a worker only from a Blob. The Blob may then load a file of this site, but only
    // with `import()`. Chrome refuses a plain `import` there.
    const source = `
      onunhandledrejection = () => postMessage('failed')
      import(${JSON.stringify(new URL(file, location.href).href)})`
    const blob = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))
    const worker = new Worker(blob)
    let ready = false

    const end = (reply: EngineReply<T>) => {
      clearTimeout(timer)
      worker.terminate()
      URL.revokeObjectURL(blob)
      resolve(reply)
    }
    let timer = setTimeout(() => end({ stopped: 'loading' }), LOAD_LIMIT_MS)

    worker.onerror = () => end({ stopped: ready ? 'crash' : 'loading' })
    worker.onmessage = ({ data }) => {
      if (ready) return end({ answer: data })
      if (data !== 'ready') return end({ stopped: 'loading' })
      ready = true
      clearTimeout(timer)
      timer = setTimeout(() => end({ stopped: 'time' }), limitMs)
      worker.postMessage(question)
    }
  })
}
