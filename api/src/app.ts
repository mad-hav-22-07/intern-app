import helmet from '@fastify/helmet'
import rateLimit from '@fastify/rate-limit'
import Fastify, { type FastifyBaseLogger, type FastifyInstance, type RawReplyDefaultExpression, type RawRequestDefaultExpression, type RawServerDefault } from 'fastify'
import {
  hasZodFastifySchemaValidationErrors,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod'
import { requireLogin } from './auth'
import type { Services } from './config'
import type { Db } from './db/client'
import { AppError } from './errors'
import { modules } from './modules'

export type App = FastifyInstance<
  RawServerDefault,
  RawRequestDefaultExpression,
  RawReplyDefaultExpression,
  FastifyBaseLogger,
  ZodTypeProvider
>

/** What each feature folder exports: it adds its own routes under its own prefix. */
export type Module = (app: App, db: Db) => void | Promise<void>

export async function buildApp({ db, verify }: Services, logger = false) {
  const app = Fastify({
    logger: logger && { redact: ['req.headers.authorization'] },
    bodyLimit: 256 * 1024,
  }).withTypeProvider<ZodTypeProvider>()

  app.setValidatorCompiler(validatorCompiler)
  app.setSerializerCompiler(serializerCompiler)
  await app.register(helmet)

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      return reply.code(error.status).send({ error: { code: error.code, message: error.message } })
    }
    if (hasZodFastifySchemaValidationErrors(error)) {
      const first = error.validation[0]
      const field = first.instancePath.slice(1).replaceAll('/', '.')
      return reply.code(400).send({
        error: { code: 'invalid', message: field ? `${field}: ${first.message}` : (first.message ?? 'Invalid request.') },
      })
    }
    const status = (error as { statusCode?: number }).statusCode ?? 500
    if (status < 500) {
      return reply.code(status).send({ error: { code: 'bad_request', message: (error as Error).message } })
    }
    request.log.error(error)
    return reply.code(500).send({ error: { code: 'server_error', message: 'Something broke on our side. Try again.' } })
  })
  app.setNotFoundHandler((_request, reply) =>
    reply.code(404).send({ error: { code: 'not_found', message: 'No such address.' } }),
  )

  app.get('/api/health', async () => ({ ok: true }))

  await app.register(async (signedIn) => {
    requireLogin(signedIn, db, verify)
    await signedIn.register(rateLimit, {
      max: 240,
      timeWindow: '1 minute',
      hook: 'preHandler',
      keyGenerator: (request) => request.user.id,
    })
    for (const [prefix, module] of Object.entries(modules)) {
      await signedIn.register(async (scope) => module(scope.withTypeProvider<ZodTypeProvider>(), db), {
        prefix: `/api${prefix}`,
      })
    }
  })

  return app
}
