import { Readable } from 'node:stream'
import { assistantInput, assistantStatus, type AssistantEvent } from '@shared/contracts/assistant'
import { claudeKey } from '../../ai/key'
import type { Module } from '../../app'
import { loadBluebook } from '../bluebook/seed'
import { answer, statusFor } from './service'

/** Lambda stops at 45 seconds. This leaves time to say so before it does. */
const ANSWER_WITHIN_MS = 40_000

async function* lines(events: AsyncGenerator<AssistantEvent>) {
  for await (const event of events) yield `${JSON.stringify(event)}\n`
}

export const assistant: Module = (app, db) => {
  const key = claudeKey()
  let loading: Promise<number> | null = null

  app.get('/', { schema: { response: { 200: assistantStatus } } }, (request) =>
    statusFor(db, request.user.id, key, request.log),
  )

  app.post('/', { schema: { body: assistantInput } }, async (request, reply) => {
    const signal = AbortSignal.timeout(Math.max(0, Math.round(ANSWER_WITHIN_MS - reply.elapsedTime)))
    // On the first question, so that starting up never waits for a sleeping database.
    loading ??= loadBluebook(db).catch((error) => {
      loading = null
      throw error
    })
    await loading
    const events = await answer(db, request.user.id, request.body, key, signal, request.log)
    return reply
      .type('application/x-ndjson; charset=utf-8')
      .header('cache-control', 'no-store')
      .send(Readable.from(lines(events)))
  })
}
