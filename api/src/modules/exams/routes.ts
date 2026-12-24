import { z } from 'zod'
import { examPaper, examResult, examStart, examSubmission, startedExam } from '@shared/contracts/exams'
import type { Module } from '../../app'
import * as service from './service'

const byId = z.object({ id: z.string().max(40) })

export const exams: Module = (app, db) => {
  app.get('/', { schema: { response: { 200: z.array(examPaper) } } }, async () => service.listPapers())

  app.post(
    '/:id/start',
    { schema: { params: byId, body: examStart, response: { 200: startedExam } } },
    (request) => service.startExam(db, request.user.id, request.params.id, request.body.challengeId),
  )

  app.post(
    '/:id/submit',
    { schema: { params: byId, body: examSubmission, response: { 200: examResult } } },
    (request) => service.submitExam(db, request.user.id, request.params.id, request.body),
  )
}
