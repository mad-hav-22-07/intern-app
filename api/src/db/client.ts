import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'
import type * as schema from './schema'

/** The part of Drizzle that behaves the same on a laptop, in tests and on Aurora. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>

/** Postgres running inside Node. No folder means in memory, which is what tests use. */
export async function openLocalDb(dataDir?: string): Promise<{ db: Db; close: () => Promise<void> }> {
  const { PGlite } = await import('@electric-sql/pglite')
  const { drizzle } = await import('drizzle-orm/pglite')
  const { migrate } = await import('drizzle-orm/pglite/migrator')
  const client = await PGlite.create(dataDir)
  const db = drizzle(client, { schema: await import('./schema') })
  await migrate(db, { migrationsFolder: 'api/drizzle' })
  return { db, close: () => client.close() }
}

export type AuroraConfig = { database: string; resourceArn: string; secretArn: string }

/** Aurora over HTTPS, so Lambda needs no private network and holds no connections. */
export async function openAuroraDb(config: AuroraConfig): Promise<Db> {
  const { RDSDataClient } = await import('@aws-sdk/client-rds-data')
  const { drizzle } = await import('drizzle-orm/aws-data-api/pg')
  return drizzle(new RDSDataClient({ maxAttempts: 6 }), {
    ...config,
    schema: await import('./schema'),
  })
}
