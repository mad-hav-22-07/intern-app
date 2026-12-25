import { setTimeout as wait } from 'node:timers/promises'
import type { AwsDataApiPgDatabase } from 'drizzle-orm/aws-data-api/pg'
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'
import { databaseWaking } from '../errors'
import { gaveUpOnWake, reachedDatabase, timeDatabase, turnedBackByWake, waitedForWake } from '../traffic'
import type * as schema from './schema'

/** The part of Drizzle that behaves the same on a laptop, in tests and on Aurora. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>

/** Postgres running inside Node. No folder means in memory, which is what tests use. */
export async function openLocalDb(dataDir?: string): Promise<{ db: Db; close: () => Promise<void> }> {
  const { PGlite } = await import('@electric-sql/pglite')
  const { drizzle } = await import('drizzle-orm/pglite')
  const { migrate } = await import('drizzle-orm/pglite/migrator')
  const client = await PGlite.create(dataDir)
  const { query, transaction } = client
  client.query = ((...args) => timeDatabase(() => query.apply(client, args))) as typeof query
  client.transaction = ((work) => timeDatabase(() => transaction.call(client, work))) as typeof transaction
  const db = drizzle(client, { schema: await import('./schema') })
  await migrate(db, { migrationsFolder: 'api/drizzle' })
  return { db, close: () => client.close() }
}

export type AuroraConfig = { database: string; resourceArn: string; secretArn: string }

/**
 * How long a script waits for a paused Aurora, which takes 15 to 30 seconds to start. So does a request that has
 * reached the database before. Any other is told at once, so that it doesn't keep a copy of the API busy.
 */
const WAKE_MS = 35_000

/** Aurora over HTTPS, so Lambda needs no private network and holds no connections. */
export async function openAuroraDb(config: AuroraConfig): Promise<Db> {
  const { DatabaseResumingException, RDSDataClient } = await import('@aws-sdk/client-rds-data')
  const { drizzle } = await import('drizzle-orm/aws-data-api/pg')
  const client = new RDSDataClient({ maxAttempts: 6 })
  client.middlewareStack.add((next) => (args) => timeDatabase(() => next(args)), { step: 'initialize' })
  client.middlewareStack.add(
    (send) => async (command) => {
      const from = Date.now()
      for (;;) {
        try {
          const reply = await send(command)
          reachedDatabase()
          return reply
        } catch (error) {
          // A refused statement never ran, so sending it again can't save anything twice.
          if (!(error instanceof DatabaseResumingException)) {
            reachedDatabase()
            throw error
          }
          if (turnedBackByWake(Date.now() - from)) throw databaseWaking()
          if (Date.now() - from > WAKE_MS) {
            gaveUpOnWake()
            throw error
          }
          await wait(1000)
          waitedForWake(Date.now() - from)
        }
      }
    },
    { step: 'initialize' },
  )
  return drizzle(client, {
    ...config,
    schema: await import('./schema'),
  })
}

/** Long enough for Aurora to hear the call. It keeps waking after we stop listening. */
const CALL_MS = 5000

/** Starts a sleeping Aurora with a question that reads nothing, and doesn't wait until it is awake. */
export async function auroraWaker({ database, resourceArn, secretArn }: AuroraConfig): Promise<() => Promise<void>> {
  const { DatabaseResumingException, ExecuteStatementCommand, RDSDataClient } = await import('@aws-sdk/client-rds-data')
  const client = new RDSDataClient({ maxAttempts: 1 })
  return async () => {
    const question = new ExecuteStatementCommand({ database, resourceArn, secretArn, sql: 'select 1' })
    try {
      await client.send(question, { abortSignal: AbortSignal.timeout(CALL_MS) })
    } catch (error) {
      if (!(error instanceof DatabaseResumingException)) throw error
    }
  }
}

/** Creates or updates the live tables. The API never does this, so every deploy runs it first. */
export async function migrateAurora(db: Db) {
  const { migrate } = await import('drizzle-orm/aws-data-api/pg/migrator')
  await migrate(db as AwsDataApiPgDatabase<typeof schema>, { migrationsFolder: 'api/drizzle' })
}
