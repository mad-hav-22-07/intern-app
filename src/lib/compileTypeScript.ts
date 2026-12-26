import { askEngine } from './engine'
import type { Stripped } from './stripTypes'
import stripTypesWorker from './stripTypes.worker?worker&url'

const LIMIT_MS = 6_000

/** Turns a student's TypeScript into JavaScript. In a worker, because the compiler is large enough to stall the page. */
export async function compileTypeScript(code: string): Promise<Stripped | { judgeDown: string }> {
  const reply = await askEngine<Stripped>(stripTypesWorker, code, LIMIT_MS)
  if ('answer' in reply) return reply.answer
  if (reply.stopped === 'loading') return { judgeDown: 'TypeScript’s compiler didn’t load. Check your connection and try again.' }
  return { judgeDown: 'TypeScript’s compiler stopped before your code ran. Try again.' }
}
