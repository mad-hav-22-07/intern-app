import { z } from 'zod'
import { uuid } from '@shared/contracts/common'
import {
  acceptInput,
  commentEdit,
  commentInput,
  forumComment,
  forumPost,
  forumStats,
  postEdit,
  postInput,
  postQuery,
  reportedPost,
  reportInput,
  thread,
  topicCounts,
  voteInput,
  voteResult,
} from '@shared/contracts/forum'
import type { Module } from '../../app'
import { requireAdmin } from '../../auth'
import * as service from './service'

const params = z.object({ id: uuid })

export const forum: Module = (app, db) => {
  app.get('/posts', { schema: { querystring: postQuery, response: { 200: z.array(forumPost) } } }, (request) =>
    service.listPosts(db, request.user.id, request.query),
  )
  app.get('/topics', { schema: { response: { 200: topicCounts } } }, () => service.topicCounts(db))
  app.get('/stats', { schema: { response: { 200: forumStats } } }, (request) =>
    service.forumStats(db, request.user.id),
  )

  app.post('/posts', { schema: { body: postInput, response: { 200: forumPost } } }, (request) =>
    service.createPost(db, request.user.id, request.body),
  )
  app.get('/posts/:id', { schema: { params, response: { 200: thread } } }, (request) =>
    service.getThread(db, request.user.id, request.params.id),
  )
  app.patch('/posts/:id', { schema: { params, body: postEdit, response: { 200: forumPost } } }, (request) =>
    service.editPost(db, request.user.id, request.params.id, request.body),
  )
  app.delete('/posts/:id', { schema: { params } }, async (request, reply) => {
    await service.deletePost(db, request.user, request.params.id)
    return reply.code(204).send()
  })
  app.put('/posts/:id/accepted', { schema: { params, body: acceptInput } }, async (request, reply) => {
    await service.acceptAnswer(db, request.user.id, request.params.id, request.body.commentId)
    return reply.code(204).send()
  })

  app.post(
    '/posts/:id/comments',
    { schema: { params, body: commentInput, response: { 200: forumComment } } },
    (request) => service.createComment(db, request.user.id, request.params.id, request.body),
  )
  app.patch('/comments/:id', { schema: { params, body: commentEdit, response: { 200: forumComment } } }, (request) =>
    service.editComment(db, request.user.id, request.params.id, request.body.body),
  )
  app.delete('/comments/:id', { schema: { params } }, async (request, reply) => {
    await service.deleteComment(db, request.user, request.params.id)
    return reply.code(204).send()
  })

  app.put('/votes', { schema: { body: voteInput, response: { 200: voteResult } } }, async (request) => ({
    score: await service.castVote(db, request.user.id, request.body.target, request.body.value),
  }))

  app.post('/reports', { schema: { body: reportInput } }, async (request, reply) => {
    await service.report(db, request.user.id, request.body.target, request.body.reason)
    return reply.code(204).send()
  })
  app.get(
    '/reports',
    { preHandler: requireAdmin, schema: { response: { 200: z.array(reportedPost) } } },
    (request) => service.openReports(db, request.user.id),
  )
  app.post('/reports/:id/dismiss', { preHandler: requireAdmin, schema: { params } }, async (request, reply) => {
    await service.dismissReports(db, request.params.id)
    return reply.code(204).send()
  })
}
