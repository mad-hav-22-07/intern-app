import type { GetMetricDataCommandInput } from '@aws-sdk/client-cloudwatch'
import type { StartQueryCommandInput } from '@aws-sdk/client-cloudwatch-logs'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { serverStats } from '@shared/contracts/admin'
import { cloudWatch, type Aws } from './cloudwatch'

const NOW = new Date('2026-12-30T12:00:30Z')
const source = { functionName: 'internapp-api', logGroup: '/aws/lambda/internapp-api', cluster: 'internapp-db' }

const row = (values: Record<string, string | number>) =>
  Object.entries(values).map(([field, value]) => ({ field, value: String(value) }))

/** Stands in for AWS, answering with whatever a test gives it. */
function fakeAws(metrics: Record<string, number[]>, logs: { totals?: object; routes?: object[] }) {
  const asked = { metrics: [] as GetMetricDataCommandInput[], queries: [] as StartQueryCommandInput[] }
  const aws: Aws = {
    metrics: async (input) => {
      asked.metrics.push(input)
      return {
        $metadata: {},
        MetricDataResults: Object.entries(metrics).map(([Id, Values]) => ({ Id, Values })),
      }
    },
    startQuery: async (input) => {
      asked.queries.push(input)
      return { $metadata: {}, queryId: input.queryString!.includes('by route') ? 'routes' : 'totals' }
    },
    queryResults: async ({ queryId }) => ({
      $metadata: {},
      status: 'Complete',
      results:
        queryId === 'routes'
          ? (logs.routes ?? []).map((r) => row(r as Record<string, string>))
          : logs.totals ? [row(logs.totals as Record<string, string>)] : [],
    }),
  }
  return { aws, asked }
}

const refusal = (name: string) => Object.assign(new Error('arn:aws:iam::123456789012:role/x is not allowed'), { name })

beforeEach(() => void vi.useFakeTimers({ now: NOW }))
afterEach(() => void vi.useRealTimers())

test('joins what AWS counts with what the request log says', async () => {
  const { aws, asked } = fakeAws(
    { invocations: [30, 12], crashes: [0, 2], throttles: [1, 3], median: [80], slowest: [900], copies: [2, 5], units: [0, 1.5], percent: [0, 37.5] },
    {
      totals: { requests: 40, errors: 1, refused: 6, median: '81.6', slowest: 720, dbMedian: 12, dbSlowest: 16000 },
      routes: [{ route: 'GET /api/forum/posts', requests: 9, errors: 1, median: 60, slowest: 720 }],
    },
  )
  const stats = serverStats.parse(await cloudWatch(source, async () => aws).read('hour'))

  expect(stats).toEqual({
    source: 'cloudwatch',
    readAt: '2026-12-30T12:00:30.000Z',
    since: '2026-12-30T11:00:00.000Z',
    requests: 40,
    delay: { median: 82, slowest: 720 },
    errors: 3,
    refused: 10,
    database: { median: 12, slowest: 16000 },
    routes: [{ route: 'GET /api/forum/posts', requests: 9, errors: 1, median: 60, slowest: 720 }],
    live: { copies: 5, databaseUnits: 1.5, databasePercent: 37.5 },
    notes: [],
  })

  const [{ MetricDataQueries, StartTime, EndTime }] = asked.metrics
  expect(EndTime!.getTime() - StartTime!.getTime()).toBe(3_600_000)
  expect(
    Object.fromEntries(
      MetricDataQueries!.map(({ Id, MetricStat }) => {
        const { Metric, Period, Stat } = MetricStat!
        const [{ Name, Value }] = Metric!.Dimensions!
        return [Id, `${Metric!.Namespace} ${Metric!.MetricName} ${Stat} ${Period} ${Name}=${Value}`]
      }),
    ),
  ).toEqual({
    invocations: 'AWS/Lambda Invocations Sum 60 FunctionName=internapp-api',
    crashes: 'AWS/Lambda Errors Sum 60 FunctionName=internapp-api',
    throttles: 'AWS/Lambda Throttles Sum 60 FunctionName=internapp-api',
    copies: 'AWS/Lambda ConcurrentExecutions Maximum 60 FunctionName=internapp-api',
    median: 'AWS/Lambda Duration p50 3600 FunctionName=internapp-api',
    slowest: 'AWS/Lambda Duration p95 3600 FunctionName=internapp-api',
    units: 'AWS/RDS ServerlessDatabaseCapacity Maximum 60 DBClusterIdentifier=internapp-db',
    percent: 'AWS/RDS ACUUtilization Maximum 60 DBClusterIdentifier=internapp-db',
  })
  for (const query of asked.queries) {
    expect(query).toMatchObject({
      logGroupName: '/aws/lambda/internapp-api',
      startTime: Date.parse('2026-12-30T11:00:00Z') / 1000,
      endTime: Date.parse('2026-12-30T12:00:00Z') / 1000,
    })
  }
})

test('a quick route that fails is listed with the slowest ones', async () => {
  const routes = Array.from({ length: 12 }, (_, i) => ({
    route: `GET /api/r${i}`, requests: 5, errors: i === 0 ? 1 : 0, median: i, slowest: i * 100,
  }))
  const { aws } = fakeAws({}, { totals: { requests: 60, errors: 1, refused: 0, median: 5, slowest: 9 }, routes })
  const stats = await cloudWatch(source, async () => aws).read('hour')
  expect(stats.routes!.map((r) => r.route)).toEqual([11, 10, 9, 8, 7, 6, 5, 4, 0].map((i) => `GET /api/r${i}`))
})

test('a quiet hour is zeros, not an error', async () => {
  const { aws } = fakeAws({}, {})
  const stats = await cloudWatch(source, async () => aws).read('hour')
  expect(stats).toMatchObject({ requests: 0, errors: 0, refused: 0, delay: null, database: null, routes: [], notes: [] })
  expect(stats.live).toEqual({ copies: 0, databaseUnits: null, databasePercent: null })
})

test('without permission to read the log, AWS’s own counts still show and the tab says what to add', async () => {
  const { aws } = fakeAws({ invocations: [7], crashes: [1], throttles: [2], median: [90.2], slowest: [400] }, {})
  aws.startQuery = async () => Promise.reject(refusal('AccessDeniedException'))
  const stats = await cloudWatch(source, async () => aws).read('day')
  expect(stats).toMatchObject({ requests: 7, errors: 1, refused: 2, delay: { median: 90, slowest: 400 }, routes: null })
  expect(stats.notes).toHaveLength(1)
  expect(stats.notes[0]).toContain('logs:StartQuery')
  expect(JSON.stringify(stats)).not.toContain('123456789012')
})

test('without permission to read metrics, the log still shows', async () => {
  const { aws } = fakeAws({}, { totals: { requests: 4, errors: 0, refused: 0, median: 5, slowest: 9 } })
  aws.metrics = async () => Promise.reject(refusal('AccessDenied'))
  const stats = await cloudWatch(source, async () => aws).read('week')
  expect(stats).toMatchObject({ requests: 4, database: null, live: null })
  expect(stats.notes[0]).toContain('cloudwatch:GetMetricData')
})

test('says which settings are missing, and asks AWS nothing about them', async () => {
  const { aws, asked } = fakeAws({}, {})
  const stats = await cloudWatch({ cluster: 'internapp-db' }, async () => aws).read('hour')
  expect(stats).toMatchObject({ requests: null, errors: null, refused: null, delay: null, routes: null })
  expect(stats.notes.join(' ')).toContain('AWS_LAMBDA_FUNCTION_NAME')
  expect(stats.notes.join(' ')).toContain('AWS_LAMBDA_LOG_GROUP_NAME')
  expect(asked.queries).toEqual([])
  expect(asked.metrics[0].MetricDataQueries!.map((q) => q.Id)).toEqual(['units', 'percent'])
})

test('gives up on a log query that doesn’t finish, before the site does', async () => {
  const { aws } = fakeAws({ invocations: [3] }, {})
  aws.queryResults = async () => ({ $metadata: {}, status: 'Running', results: [] })
  const reading = cloudWatch(source, async () => aws).read('week')
  await vi.advanceTimersByTimeAsync(20_000)
  const stats = await reading
  expect(stats).toMatchObject({ requests: 3, routes: null })
  expect(stats.notes[0]).toMatch(/took too long/)
})
