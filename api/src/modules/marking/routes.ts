import { markingInput, markingReply, markingStatus } from '@shared/contracts/marking'
import { timeLimit } from '../../ai/reply'
import type { Module } from '../../app'
import { geminiMarker } from './gemini'
import { markAnswer, statusFor } from './service'

/** The browser gives up after 40 seconds. This leaves time to say why. */
const ANSWER_WITHIN_MS = 36_000

export const marking: Module = (app) => {
  const marker = geminiMarker()

  app.get('/', { schema: { response: { 200: markingStatus } } }, (request) => statusFor(request.user.id, marker))

  app.post('/', { schema: { body: markingInput, response: { 200: markingReply } } }, (request, reply) => {
    const signal = timeLimit(reply, ANSWER_WITHIN_MS)
    reply.header('cache-control', 'no-store')
    return markAnswer(request.user.id, request.body, marker, signal, request.log)
  })
}
