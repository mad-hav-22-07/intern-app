import { competition, competitionEdit, competitionInput } from '@shared/contracts/competitions'
import { z } from 'zod'
import type { Module } from '../../app'
import { requireAdmin } from '../../auth'
import { add, edit, listOpen, remove } from './service'

const params = z.object({ id: z.string().max(80) })

export const competitions: Module = (app, db) => {
  app.get('/', { schema: { response: { 200: z.array(competition) } } }, () => listOpen(db))

  app.post(
    '/',
    { preHandler: requireAdmin, schema: { body: competitionInput, response: { 200: competition } } },
    (request) => add(db, request.body),
  )

  app.patch(
    '/:id',
    { preHandler: requireAdmin, schema: { params, body: competitionEdit, response: { 200: competition } } },
    (request) => edit(db, request.params.id, request.body),
  )

  app.delete('/:id', { preHandler: requireAdmin, schema: { params } }, async (request, reply) => {
    await remove(db, request.params.id)
    return reply.code(204).send()
  })
}
