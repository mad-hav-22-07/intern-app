import { Readable } from 'node:stream'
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
  type InterviewEvent,
} from '@shared/contracts/interviews'
import { claudeKey } from '../../ai/key'
import type { Module } from '../../app'
import { claudeInterviewer } from './claude'
import { hint, review, start, statusFor, turn } from './service'

/** The browser gives up after 40 seconds. This leaves time to say why, and to free the interview again. */
const ANSWER_WITHIN_MS = 36_000

async function* lines(events: AsyncGenerator<InterviewEvent>) {
  for await (const event of events) yield `${JSON.stringify(event)}\n`
}

export const interviews: Module = (app, db) => {
  const interviewer = claudeInterviewer(claudeKey())
  const params = z.object({ id: uuid })
  const within = (elapsed: number) => AbortSignal.timeout(Math.max(0, Math.round(ANSWER_WITHIN_MS - elapsed)))

  app.get('/', { schema: { response: { 200: interviewStatus } } }, (request) =>
    statusFor(db, request.user.id, interviewer, request.log),
  )

  app.post('/', { schema: { body: interviewStart, response: { 200: startedInterview } } }, (request, reply) =>
    start(db, request.user.id, request.body, interviewer, within(reply.elapsedTime), request.log),
  )

  app.post('/:id/turns', { schema: { params, body: interviewSoFar } }, async (request, reply) => {
    const { id } = request.params
    const signal = within(reply.elapsedTime)
    const events = await turn(db, request.user.id, id, request.body.exchanges, interviewer, signal, request.log)
    return reply
      .type('application/x-ndjson; charset=utf-8')
      .header('cache-control', 'no-store')
      .send(Readable.from(lines(events)))
  })

  app.post('/:id/hint', { schema: { params, body: hintInput, response: { 200: hintReply } } }, (request, reply) => {
    reply.header('cache-control', 'no-store')
    return hint(db, request.user.id, request.params.id, request.body, interviewer, within(reply.elapsedTime), request.log)
  })

  app.post('/:id/review', { schema: { params, body: interviewSoFar, response: { 200: interviewReview } } }, (request, reply) => {
    reply.header('cache-control', 'no-store')
    const signal = within(reply.elapsedTime)
    return review(db, request.user.id, request.params.id, request.body.exchanges, interviewer, signal, request.log)
  })
}
