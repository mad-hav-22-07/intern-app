import { askAnswer, askInput, company } from '@shared/contracts/bluebook'
import { z } from 'zod'
import { COMPANIES } from '../../../data/bluebook'
import type { Module } from '../../app'
import { connectClaude } from './claude'
import { loadBluebook } from './seed'
import { answerQuestion } from './service'

export const bluebook: Module = (app, db) => {
  const askClaude = connectClaude()
  let loading: Promise<number> | null = null

  app.get('/companies', { schema: { response: { 200: z.array(company) } } }, () => COMPANIES)

  app.post(
    '/ask',
    { schema: { body: askInput, response: { 200: askAnswer } } },
    async (request) => {
      // On the first question, so that starting up never waits for a sleeping database.
      loading ??= loadBluebook(db).catch((error) => {
        loading = null
        throw error
      })
      await loading
      return answerQuestion(db, request.user.id, request.body, askClaude, request.log)
    },
  )
}
