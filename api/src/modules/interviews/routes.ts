import { z } from 'zod'
import { uuid } from '@shared/contracts/common'
import {
  hintInput,
  hintReply,
  interviewReview,
  interviewSoFar,
  interviewStart,
  interviewStatus,
  startedInterview,
} from '@shared/contracts/interviews'
import { INTERVIEWS_OPEN } from '@shared/interviewsOpen'
import { claudeKey } from '../../ai/key'
import { sendLines, timeLimit } from '../../ai/reply'
import type { Module } from '../../app'
import { claudeInterviewer } from './claude'
import { closed, hint, review, start, statusFor, turn } from './service'

/** The browser gives up after 40 seconds. This leaves time to say why, and to free the interview again. */
const ANSWER_WITHIN_MS = 36_000

export const interviews: Module = (app, db) => {
  if (!INTERVIEWS_OPEN) {
    app.addHook('onRequest', async () => {
      throw closed()
    })
  }
  const interviewer = claudeInterviewer(claudeKey())
  const params = z.object({ id: uuid })

  app.get('/', { schema: { response: { 200: interviewStatus } } }, (request) =>
    statusFor(db, request.user.id, interviewer, request.log),
  )

  app.post('/', { schema: { body: interviewStart, response: { 200: startedInterview } } }, (request, reply) =>
    start(db, request.user.id, request.body, interviewer, timeLimit(reply, ANSWER_WITHIN_MS), request.log),
  )

  app.post('/:id/turns', { schema: { params, body: interviewSoFar } }, async (request, reply) => {
    const { id } = request.params
    const signal = timeLimit(reply, ANSWER_WITHIN_MS)
    return sendLines(reply, await turn(db, request.user.id, id, request.body.exchanges, interviewer, signal, request.log))
  })

  app.post('/:id/hint', { schema: { params, body: hintInput, response: { 200: hintReply } } }, (request, reply) => {
    reply.header('cache-control', 'no-store')
    const signal = timeLimit(reply, ANSWER_WITHIN_MS)
    return hint(db, request.user.id, request.params.id, request.body, interviewer, signal, request.log)
  })

  app.post('/:id/review', { schema: { params, body: interviewSoFar, response: { 200: interviewReview } } }, (request, reply) => {
    reply.header('cache-control', 'no-store')
    const signal = timeLimit(reply, ANSWER_WITHIN_MS)
    return review(db, request.user.id, request.params.id, request.body.exchanges, interviewer, signal, request.log)
  })
}
