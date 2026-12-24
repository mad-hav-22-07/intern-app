import { z } from 'zod'
import { attempt, attemptSummary, roundSubmission, savedRound } from '@shared/contracts/attempts'
import { uuid } from '@shared/contracts/common'
import type { Module } from '../../app'
import * as service from './service'

const byId = z.object({ id: uuid })

export const attempts: Module = (app, db) => {
  app.get('/', { schema: { response: { 200: z.array(attemptSummary) } } }, (request) =>
    service.listAttempts(db, request.user.id),
  )

  app.get('/:id', { schema: { params: byId, response: { 200: attempt } } }, (request) =>
    service.getAttempt(db, request.user.id, request.params.id),
  )

  app.post('/', { schema: { body: roundSubmission, response: { 200: savedRound } } }, (request) =>
    service.submitRound(db, request.user.id, request.body),
  )
}
