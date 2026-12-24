import type { ExecuteStatementCommandInput, RDSDataClient } from '@aws-sdk/client-rds-data'
import { drizzle } from 'drizzle-orm/aws-data-api/pg'
import { expect, test } from 'vitest'
import type { User } from '../../auth'
import * as schema from '../../db/schema'
import { importItems, logActivity, setDailyGoal, updateItems, updateProfile } from './service'

const USER = '0b44a36a-2c94-4b0c-8804-2e07b3084dda'
const sent: ExecuteStatementCommandInput[] = []

/** Stands in for Aurora. It records each statement, and answers an insert or delete with one row. */
class FakeClient {
  async send({ input }: { input: ExecuteStatementCommandInput }) {
    if (!input.sql) return { transactionId: 't1' }
    sent.push(input)
    if (/^(update|select "(kind|day)")/.test(input.sql)) return { records: [] }
    const field = /returning "(created_at|item_id)"/.test(input.sql) ? { stringValue: '2026-12-24' } : { longValue: 1 }
    return { records: [[field]] }
  }
}

// The other tests use a different Postgres driver, and Drizzle's Aurora one supports less.
test('every write can be sent through the live database driver', async () => {
  const db = drizzle(new FakeClient() as unknown as RDSDataClient, {
    database: 'd',
    resourceArn: 'r',
    secretArn: 's',
    schema,
  })
  const ids = Array.from({ length: 1200 }, (_, i) => `${'x'.repeat(110)}${i}`)
  await updateItems(db, USER, { kind: 'resource', ids, done: true, log: true })
  await updateItems(db, USER, { kind: 'resource', ids, done: false, log: true })
  await logActivity(db, USER, 'forum')
  await updateProfile(db, USER, { name: 'Asha', targetRoles: ['sde', 'quant'] })
  await setDailyGoal(db, USER, 5)
  await importItems(db, { id: USER } as User, { resource: ids, problem: ids })

  expect(sent.length).toBeGreaterThan(8)
  for (const { sql, parameters } of sent) {
    expect(sql!.length).toBeLessThan(65_536)
    expect(parameters!.length).toBeLessThanOrEqual(2000)
  }
})
