import { feedbackInput, feedbackReply, feedbackStatus } from '@shared/contracts/feedback'
import { claudeKey } from '../../ai/key'
import type { Module } from '../../app'
import { claudeMarker } from './claude'
import { giveFeedback, statusFor } from './service'

/** The browser gives up after 40 seconds. This leaves time to say why, and to give the check back. */
const ANSWER_WITHIN_MS = 36_000

export const feedback: Module = (app, db) => {
  const marker = claudeMarker(claudeKey())

  app.get('/', { schema: { response: { 200: feedbackStatus } } }, (request) =>
    statusFor(db, request.user.id, marker, request.log),
  )

  app.post('/', { schema: { body: feedbackInput, response: { 200: feedbackReply } } }, (request, reply) => {
    const signal = AbortSignal.timeout(Math.max(0, Math.round(ANSWER_WITHIN_MS - reply.elapsedTime)))
    reply.header('cache-control', 'no-store')
    return giveFeedback(db, request.user.id, request.body, marker, signal, request.log)
  })
}
