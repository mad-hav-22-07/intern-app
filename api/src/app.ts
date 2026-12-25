import helmet from '@fastify/helmet'
import rateLimit from '@fastify/rate-limit'
import { DrizzleQueryError } from 'drizzle-orm'
import Fastify, { LogController, type FastifyBaseLogger, type FastifyInstance, type RawReplyDefaultExpression, type RawRequestDefaultExpression, type RawServerDefault } from 'fastify'
import {
  hasZodFastifySchemaValidationErrors,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod'
import { rememberAdmins, requireLogin } from './auth'
import type { Services } from './config'
import type { Db } from './db/client'
import { errorsInLog } from './error-log'
import { AppError } from './errors'
import { modules } from './modules'
import { inMemory } from './modules/admin/memory'
import { serverRoute } from './modules/admin/routes'
import { measureRequests } from './traffic'

export type App = FastifyInstance<
  RawServerDefault,
  RawRequestDefaultExpression,
  RawReplyDefaultExpression,
  FastifyBaseLogger,
  ZodTypeProvider
>

/** What each feature folder exports: it adds its own routes under its own prefix. */
export type Module = (app: App, db: Db) => void | Promise<void>

/** Each copy of the API asks this often at most, however many people open the sign-in page. */
const WAKE_AGAIN_MS = 60_000

export async function buildApp(
  { db, verify, server = inMemory(), wake }: Services,
  logger: boolean | { write: (line: string) => void } = false,
) {
  const app = Fastify({
    logger: logger && {
      redact: ['req.headers.authorization', 'req.headers["x-login"]'],
      stream: logger === true ? undefined : logger,
      ...errorsInLog,
    },
    // Fastify's own request lines hold the full address, search text included, and the IP.
    logController: new LogController({ disableRequestLogging: true }),
    bodyLimit: 256 * 1024,
  }).withTypeProvider<ZodTypeProvider>()

  measureRequests(app, server.record)

  app.setValidatorCompiler(validatorCompiler)
  app.setSerializerCompiler(serializerCompiler)
  await app.register(helmet)

  app.setErrorHandler((thrown, request, reply) => {
    // Drizzle puts every error of the database's client inside one of its own.
    const error = thrown instanceof DrizzleQueryError && thrown.cause instanceof AppError ? thrown.cause : thrown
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
    // The student closed the page or stopped the reply before its first word, so nobody is left to answer.
    if (reply.raw.destroyed && (error as { code?: string }).code === 'ERR_STREAM_PREMATURE_CLOSE') {
      request.log.info('The student left before the reply began')
      return reply.hijack()
    }
    const status = (error as { statusCode?: number }).statusCode ?? 500
    if (status < 500) {
      return reply.code(status).send({ error: { code: 'bad_request', message: (error as Error).message } })
    }
    request.log.error({ err: error }, 'A request failed')
    return reply.code(500).send({ error: { code: 'server_error', message: 'Something broke on our side. Try again.' } })
  })
  app.setNotFoundHandler((_request, reply) =>
    reply.code(404).send({ error: { code: 'not_found', message: 'No such address.' } }),
  )

  app.get('/api/health', async () => ({ ok: true }))

  // Open to anyone, so the limit is on what we do and not on who asks, and the answer never says how it went.
  let wokenAt = -Infinity
  app.post('/api/wake', { bodyLimit: 1 }, async (request, reply) => {
    if (wake && Date.now() - wokenAt >= WAKE_AGAIN_MS) {
      wokenAt = Date.now()
      await wake().catch((err: unknown) => request.log.warn({ err }, 'The database could not be woken early'))
    }
    return reply.code(204).send()
  })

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

  await app.register(async (scope) => {
    requireLogin(scope, db, verify, rememberAdmins())
    await scope.register(rateLimit, {
      max: 30,
      timeWindow: '1 minute',
      hook: 'preHandler',
      keyGenerator: (request) => request.user.id,
    })
    serverRoute(scope.withTypeProvider<ZodTypeProvider>(), server)
  })

  return app
}
