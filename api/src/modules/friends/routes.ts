import { z } from 'zod'
import { uuid } from '@shared/contracts/common'
import {
  challenge,
  challengeInput,
  challengeResult,
  friendProfile,
  friendRequest,
  friendRequestInput,
  friendsOverview,
  leaderboardQuery,
  leaderboardRow,
  peopleQuery,
  personResult,
} from '@shared/contracts/friends'
import type { Module } from '../../app'
import { AppError } from '../../errors'
import * as service from './service'

const byId = z.object({ id: uuid })
const byUser = z.object({ userId: uuid })

export const friends: Module = (app, db) => {
  app.get('/', { schema: { response: { 200: friendsOverview } } }, (request) =>
    service.getOverview(db, request.user.id),
  )

  app.get(
    '/people',
    {
      schema: { querystring: peopleQuery, response: { 200: z.array(personResult) } },
      config: {
        // Low enough that copying the whole batch out takes hours.
        rateLimit: {
          max: 100,
          timeWindow: '1 hour',
          errorResponseBuilder: (_request, { after }) =>
            new AppError(429, 'too_many_requests', `Too many searches. Try again in ${after}.`),
        },
      },
    },
    (request) => service.searchPeople(db, request.user.id, request.query.q),
  )

  app.post(
    '/requests',
    { schema: { body: friendRequestInput, response: { 200: friendRequest } } },
    (request) => service.sendRequest(db, request.user.id, request.body.userId),
  )

  app.post('/requests/:id/accept', { schema: { params: byId } }, async (request, reply) => {
    await service.acceptRequest(db, request.user.id, request.params.id)
    return reply.code(204).send()
  })

  app.delete('/requests/:id', { schema: { params: byId } }, async (request, reply) => {
    await service.dropRequest(db, request.user.id, request.params.id)
    return reply.code(204).send()
  })

  app.get('/:userId', { schema: { params: byUser, response: { 200: friendProfile } } }, (request) =>
    service.getProfile(db, request.user.id, request.params.userId),
  )

  app.delete('/:userId', { schema: { params: byUser } }, async (request, reply) => {
    await service.removeFriend(db, request.user.id, request.params.userId)
    return reply.code(204).send()
  })

  app.get(
    '/leaderboard',
    { schema: { querystring: leaderboardQuery, response: { 200: z.array(leaderboardRow) } } },
    (request) => service.getLeaderboard(db, request.user, request.query.range),
  )

  app.get('/challenges', { schema: { response: { 200: z.array(challenge) } } }, (request) =>
    service.listChallenges(db, request.user.id),
  )

  app.post(
    '/challenges',
    { schema: { body: challengeInput, response: { 200: challenge } } },
    (request) => service.createChallenge(db, request.user.id, request.body),
  )

  app.post(
    '/challenges/:id/accept',
    { schema: { params: byId, response: { 200: challenge } } },
    (request) => service.answerChallenge(db, request.user.id, request.params.id, 'accepted'),
  )

  app.post(
    '/challenges/:id/decline',
    { schema: { params: byId, response: { 200: challenge } } },
    (request) => service.answerChallenge(db, request.user.id, request.params.id, 'declined'),
  )

  app.post(
    '/challenges/:id/result',
    { schema: { params: byId, body: challengeResult, response: { 200: challenge } } },
    (request) => service.submitCodingResult(db, request.user.id, request.params.id, request.body),
  )
}
