import { peopleStats as peopleSchema, serverQuery, serverStats } from '@shared/contracts/admin'
import type { App, Module } from '../../app'
import { requireAdmin } from '../../auth'
import type { ServerNumbers } from './memory'
import { peopleStats } from './people'

export const admin: Module = (app, db) => {
  app.get('/people', { preHandler: requireAdmin, schema: { response: { 200: peopleSchema } } }, () => peopleStats(db))
}

/** Not in `admin`, because everything there asks the database who is calling. */
export function serverRoute(app: App, server: ServerNumbers) {
  app.get(
    '/api/admin/server',
    { preHandler: requireAdmin, schema: { querystring: serverQuery, response: { 200: serverStats } } },
    (request) => server.read(request.query.range),
  )
}
