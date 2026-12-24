import {
  activityLog,
  browserImport,
  itemsUpdate,
  me as meSchema,
  profile,
  profileUpdate,
  settingsUpdate,
  todayCount,
} from '@shared/contracts/me'
import type { Module } from '../../app'
import { getMe, importItems, logActivity, setDailyGoal, updateItems, updateProfile } from './service'

export const me: Module = (app, db) => {
  app.get('/', { schema: { response: { 200: meSchema } } }, (request) => getMe(db, request.user))

  app.patch(
    '/profile',
    { schema: { body: profileUpdate, response: { 200: profile } } },
    (request) => updateProfile(db, request.user.id, request.body),
  )

  app.patch('/settings', { schema: { body: settingsUpdate } }, async (request, reply) => {
    await setDailyGoal(db, request.user.id, request.body.dailyGoal)
    return reply.code(204).send()
  })

  app.put(
    '/items',
    { schema: { body: itemsUpdate, response: { 200: todayCount } } },
    (request) => updateItems(db, request.user.id, request.body),
  )

  app.post(
    '/activity',
    { schema: { body: activityLog, response: { 200: todayCount } } },
    (request) => logActivity(db, request.user.id, request.body.kind),
  )

  app.post(
    '/import',
    { schema: { body: browserImport, response: { 200: meSchema } } },
    (request) => importItems(db, request.user, request.body.items),
  )
}
