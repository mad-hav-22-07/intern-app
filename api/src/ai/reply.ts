import { Readable } from 'node:stream'
import type { FastifyReply } from 'fastify'

const ends = new WeakMap<AbortSignal, number>()

/** Stops the work on a request that many milliseconds after it came in, however long the database took to wake. */
export function timeLimit(reply: FastifyReply, ms: number): AbortSignal {
  const left = Math.max(0, Math.round(ms - reply.elapsedTime))
  const signal = AbortSignal.timeout(left)
  ends.set(signal, performance.now() + left)
  return signal
}

/** Milliseconds until a signal from `timeLimit` stops the work. None for any other signal. */
export const timeLeft = (signal: AbortSignal) => Math.max(0, (ends.get(signal) ?? 0) - performance.now())

async function* linesOf(events: AsyncGenerator<object>) {
  for await (const event of events) yield `${JSON.stringify(event)}\n`
}

/** Sends each event as a line of JSON, as soon as it exists. */
export const sendLines = (reply: FastifyReply, events: AsyncGenerator<object>) =>
  reply
    .type('application/x-ndjson; charset=utf-8')
    .header('cache-control', 'no-store')
    .send(Readable.from(linesOf(events)))
