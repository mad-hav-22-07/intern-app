import { askAnswer, askInput, company } from '@shared/contracts/bluebook'
import { z } from 'zod'
import { COMPANIES } from '../../../data/bluebook'
import type { Module } from '../../app'
import { connectClaude } from './claude'
import { loadBluebook } from './seed'
import { answerQuestion } from './service'

/** The browser gives up after 40 seconds, and waking the database can take most of them. */
const ANSWER_WITHIN_MS = 37_000

export const bluebook: Module = (app, db) => {
  const askClaude = connectClaude()
  let loading: Promise<number> | null = null

  app.get('/companies', { schema: { response: { 200: z.array(company) } } }, () => COMPANIES)

  app.post(
    '/ask',
    { schema: { body: askInput, response: { 200: askAnswer } } },
    async (request, reply) => {
      const giveUpAt = Date.now() - reply.elapsedTime + ANSWER_WITHIN_MS
      // On the first question, so that starting up never waits for a sleeping database.
      loading ??= loadBluebook(db).catch((error) => {
        loading = null
        throw error
      })
      await loading
      return answerQuestion(db, request.user.id, request.body, askClaude, giveUpAt, request.log)
    },
  )
}
