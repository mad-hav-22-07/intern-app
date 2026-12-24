import type { ExecuteStatementCommandInput, RDSDataClient } from '@aws-sdk/client-rds-data'
import { drizzle } from 'drizzle-orm/aws-data-api/pg'
import { expect, test } from 'vitest'
import * as schema from '../../db/schema'
import { peopleStats } from './people'

// The other tests use a different Postgres driver, which works out types that Aurora must be told.
test('the people counts take three statements on the live driver, with every date typed', async () => {
  const sent: ExecuteStatementCommandInput[] = []
  class FakeClient {
    async send({ input }: { input: ExecuteStatementCommandInput }) {
      sent.push(input)
      if (!input.sql!.includes('union all')) return { records: [] }
      const names = input.parameters!.flatMap(({ value }) =>
        /^[a-zA-Z]+$/.test(value!.stringValue ?? '') ? [value!.stringValue!] : [],
      )
      return { records: names.map((name) => [{ stringValue: name }, ...[1, 2, 3].map((longValue) => ({ longValue }))]) }
    }
  }
  const db = drizzle(new FakeClient() as unknown as RDSDataClient, { database: 'd', resourceArn: 'r', secretArn: 's', schema })
  const stats = await peopleStats(db)

  expect(stats.joined).toEqual({ today: 1, week: 2, total: 3 })
  expect(stats.aiQuestions).toEqual({ today: 1, week: 2, total: 3 })
  expect(sent).toHaveLength(3)
  const untypedDates = sent
    .flatMap((s) => s.parameters!)
    .filter((p) => /^\d{4}-/.test(p.value!.stringValue ?? '') && !p.typeHint)
  expect(untypedDates).toEqual([])
})
