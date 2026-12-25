import { Readable } from 'node:stream'
import type { FastifyReply } from 'fastify'

/** Stops the work on a request that many milliseconds after it came in, however long the database took to wake. */
export const timeLimit = (reply: FastifyReply, ms: number) =>
  AbortSignal.timeout(Math.max(0, Math.round(ms - reply.elapsedTime)))

async function* linesOf(events: AsyncGenerator<object>) {
  for await (const event of events) yield `${JSON.stringify(event)}\n`
}

/** Sends each event as a line of JSON, as soon as it exists. */
export const sendLines = (reply: FastifyReply, events: AsyncGenerator<object>) =>
  reply
    .type('application/x-ndjson; charset=utf-8')
    .header('cache-control', 'no-store')
    .send(Readable.from(linesOf(events)))
