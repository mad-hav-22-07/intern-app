import type { GetMetricDataCommandInput } from '@aws-sdk/client-cloudwatch'
import type { StartQueryCommandInput } from '@aws-sdk/client-cloudwatch-logs'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { CLAUDE_ROUTES, serverStats } from '@shared/contracts/admin'
import { cloudWatch, type Aws } from './cloudwatch'

const NOW = new Date('2026-12-30T12:00:30Z')
const source = { functionName: 'internapp-api', logGroup: '/aws/lambda/internapp-api', cluster: 'internapp-db' }

const row = (values: Record<string, string | number>) =>
  Object.entries(values).map(([field, value]) => ({ field, value: String(value) }))

const MINUTE = 60_000
/** Numbers for the minutes from 11:00, the start of the hour that `NOW` ends. */
const FROM = Date.parse('2026-12-30T11:00:00Z')
const minutes = (length: number, value: (minute: number) => number) => Array.from({ length }, (_, i) => value(i))

/** Stands in for AWS, answering with whatever a test gives it. */
function fakeAws(metrics: Record<string, number[]>, logs: { totals?: object[]; routes?: object[] }, from = FROM) {
  const asked = { metrics: [] as GetMetricDataCommandInput[], queries: [] as StartQueryCommandInput[] }
  const aws: Aws = {
    metrics: async (input) => {
      asked.metrics.push(input)
      return {
        $metadata: {},
        MetricDataResults: Object.entries(metrics).map(([Id, all]) => {
          // AWS leaves out a minute in which a function wasn't called.
          const points = all.map((n, i) => ({ n, at: new Date(from + i * MINUTE) })).filter(({ n }) => n || Id !== 'invocations')
          return { Id, Values: points.map(({ n }) => n), Timestamps: points.map(({ at }) => at) }
        }),
      }
    },
    startQuery: async (input) => {
      asked.queries.push(input)
      return { $metadata: {}, queryId: input.queryString!.includes('by route') ? 'routes' : 'totals' }
    },
    queryResults: async ({ queryId }) => ({
      $metadata: {},
      status: 'Complete',
      results: ((queryId === 'routes' ? logs.routes : logs.totals) ?? []).map((r) => row(r as Record<string, string>)),
    }),
  }
  return { aws, asked }
}

const refusal = (name: string) => Object.assign(new Error('arn:aws:iam::123456789012:role/x is not allowed'), { name })

beforeEach(() => void vi.useFakeTimers({ now: NOW }))
afterEach(() => void vi.useRealTimers())

test('joins what AWS counts with what the request log says', async () => {
  const { aws, asked } = fakeAws(
    { invocations: [30, 12], crashes: [0, 2], throttles: [1, 3], copies: [2, 5], units: [0, 1.5], percent: [0, 37.5] },
    {
      totals: [
        { kind: 'ours', requests: 40, errors: 1, refused: 6, median: '81.6', slowest: 720, longest: 800, dbRequests: 31, dbMedian: 12, dbSlowest: 300, dbLongest: 410 },
        { kind: 'waking', requests: 2, errors: 0, refused: 0, median: 9000, slowest: 16000, longest: 16000, dbRequests: 2, dbMedian: 8900, dbSlowest: 15900, dbLongest: 15900, gaveUps: 0, lastAsleep: 0 },
        { kind: 'claude', requests: 3, errors: 1, refused: 1, median: 6000, slowest: 9000, longest: 9000, dbRequests: 3, dbMedian: 90, dbSlowest: 95, dbLongest: 95 },
      ],
      routes: [
        { route: 'GET /api/forum/posts', kind: 'ours', requests: 9, errors: 1, median: 60, slowest: 720, longest: 720 },
        { route: 'GET /api/forum/posts', kind: 'waking', requests: 1, errors: 0, median: 9000, slowest: 9000, longest: 9000 },
        { route: 'GET /api/me', kind: 'waking', requests: 1, errors: 0, median: 16000, slowest: 16000, longest: 16000 },
      ],
    },
  )
  const stats = serverStats.parse(await cloudWatch(source, async () => aws).read('hour'))

  expect(stats).toEqual({
    source: 'cloudwatch',
    readAt: '2026-12-30T12:00:30.000Z',
    since: '2026-12-30T11:00:00.000Z',
    requests: 45,
    delay: { requests: 40, median: 82, slowest: 720, longest: 800 },
    errors: 4,
    refused: 7,
    database: { requests: 31, median: 12, slowest: 300, longest: 410 },
    waking: { askedAgain: 0, waited: { requests: 2, median: 9000, slowest: 16000, longest: 16000 }, gaveUp: 0, stillAsleep: false },
    routes: [
      { route: 'GET /api/forum/posts', requests: 10, errors: 1, delay: { requests: 9, median: 60, slowest: 720, longest: 720 } },
    ],
    live: { copies: 5, turnedAway: 4, databaseWakes: 1, databaseUnits: 1.5, databasePercent: 37.5, databaseFullMinutes: 0 },
    notes: [],
  })

  const [{ MetricDataQueries, StartTime, EndTime }] = asked.metrics
  expect(EndTime!.getTime() - StartTime!.getTime()).toBe(70 * MINUTE)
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
    units: 'AWS/RDS ServerlessDatabaseCapacity Maximum 60 DBClusterIdentifier=internapp-db',
    percent: 'AWS/RDS ACUUtilization Maximum 60 DBClusterIdentifier=internapp-db',
    processor: 'AWS/RDS CPUUtilization Maximum 60 DBClusterIdentifier=internapp-db',
  })
  for (const query of asked.queries) {
    expect(query).toMatchObject({
      logGroupName: '/aws/lambda/internapp-api',
      startTime: Date.parse('2026-12-30T11:00:00Z') / 1000,
      endTime: Date.parse('2026-12-30T12:00:00Z') / 1000,
    })
  }
})

type Line = Record<string, string | number | boolean>

/** A laptop has no CloudWatch, so this follows its rules for the `case(…) as name` that sorts requests. */
function fieldOf(query: string, name: string, line: Line) {
  const branches = new RegExp(`case\\(((?:[^()]|\\([^()]*\\))*)\\) as ${name}\\b`).exec(query)![1].split(', ')
  const valueOf = (text: string) => (text.startsWith("'") ? text.slice(1, -1) : (line[text] ?? Number(text)))
  while (branches.length > 1) {
    const [condition, value] = branches.splice(0, 2)
    const present = /^ispresent\((\w+)\)$/.exec(condition)
    const [field, sign, limit] = condition.split(/ (>=|>|<|=) /)
    const [a, b] = [line[field], valueOf(limit ?? '')]
    if (present ? present[1] in line : sign === '=' ? a === b : sign === '<' ? a < b : sign === '>' ? a > b : a >= b) return valueOf(value)
  }
  return valueOf(branches[0])
}

test('a wake is told by its mark, and by a long wait only on lines from before there was one', async () => {
  const { aws, asked } = fakeAws({}, {})
  await cloudWatch(source, async () => aws).read('week')
  for (const { queryString } of asked.queries) {
    const kind = (line: Line) => fieldOf(queryString!, 'kind', { route: 'GET /api/me', ...line })
    expect(kind({ dbMs: 15000, wakeMs: 14000 })).toBe('waking')
    expect(kind({ dbMs: 30, wakeMs: 0 })).toBe('ours')
    // A database that is slow while awake must not be excused.
    expect(kind({ dbMs: 15000, wakeMs: 0 })).toBe('ours')
    expect(kind({ dbMs: 14100 })).toBe('waking')
    expect(kind({ dbMs: 328 })).toBe('ours')
    expect(kind({})).toBe('ours')
    for (const route of CLAUDE_ROUTES) {
      expect(kind({ route, dbMs: 90, wakeMs: 0 })).toBe('claude')
      expect(kind({ route, dbMs: 9000, wakeMs: 8000 })).toBe('waking')
    }
    // Opening an interview asks Claude nothing.
    expect(kind({ route: 'POST /api/interviews', dbMs: 90, wakeMs: 0 })).toBe('ours')
  }
})

test('the log query stays within the ten branches that CloudWatch allows in a `case`', async () => {
  const { aws, asked } = fakeAws({}, {})
  await cloudWatch(source, async () => aws).read('week')
  for (const { queryString } of asked.queries) {
    const cases = [...queryString!.matchAll(/case\(((?:[^()]|\([^()]*\))*)\)/g)].map(([, inside]) => Math.ceil(inside.split(', ').length / 2))
    expect(Math.max(...cases)).toBeGreaterThan(CLAUDE_ROUTES.length)
    expect(Math.max(...cases)).toBeLessThanOrEqual(10)
  }
})

test('only a request that stopped waiting counts as giving up, and only a finished one as reaching the database', async () => {
  const { aws, asked } = fakeAws({}, {})
  await cloudWatch(source, async () => aws).read('week')
  const totals = asked.queries.find((q) => q.queryString!.includes('reachedAt'))!.queryString!
  const read = (line: Line) => {
    const failed = fieldOf(totals, 'failed', line)
    const gaveUp = fieldOf(totals, 'gaveUp', line)
    const asleepAt = fieldOf(totals, 'asleepAt', { ...line, at: 1700 })
    const all = { ...line, failed, asleepAt, at: 1700 } as Line
    return [gaveUp, asleepAt, fieldOf(totals, 'reachedAt', all), failed, fieldOf(totals, 'askedAgain', line)]
  }
  expect(read({ status: 500, dbMs: 35_110, wakeMs: 35_100, wakeFailed: true })).toEqual([1, 1700, 0, 1, 0])
  // The site asks again after this one by itself.
  expect(read({ status: 503, dbMs: 120, wakeMs: 120, waking: true })).toEqual([0, 1700, 0, 0, 1])
  // The database woke, and then our own code failed: that address is what to fix.
  expect(read({ status: 500, dbMs: 9000, wakeMs: 8000 })).toEqual([0, 0, 0, 1, 0])
  expect(read({ status: 200, dbMs: 9000, wakeMs: 8000 })).toEqual([0, 0, 1700, 0, 0])
  expect(read({ status: 404, dbMs: 30, wakeMs: 0 })).toEqual([0, 0, 1700, 0, 0])
  expect(read({ status: 401 })).toEqual([0, 0, 0, 0, 0])
})

test('a request that gave up on a wake is not held against its address, and says whether the database woke since', async () => {
  const gaveUpAt = FROM + 20 * MINUTE + 5000
  const row = { kind: 'waking', requests: 2, errors: 2, gaveUps: 2, median: 35100, slowest: 35118, longest: 35118 }
  const read = async (lastReached: number, units: number[]) => {
    const { aws } = fakeAws(
      { invocations: minutes(60, () => 1), units },
      {
        totals: [{ ...row, refused: 0, lastAsleep: gaveUpAt, lastReached: 0 }, { kind: 'ours', requests: 5, errors: 0, median: 70, slowest: 90, longest: 90, lastAsleep: 0, lastReached }],
        routes: [{ ...row, route: 'GET /api/me' }, { ...row, route: 'GET /api/friends', errors: 2, gaveUps: 1 }],
      },
    )
    return cloudWatch(source, async () => aws).read('hour')
  }
  const asleep = minutes(60, () => 0)

  const stuck = await read(gaveUpAt - MINUTE, asleep)
  expect(stuck).toMatchObject({ errors: 2, waking: { waited: { requests: 2 }, gaveUp: 2, stillAsleep: true }, live: { databaseWakes: 0 } })
  expect(stuck.routes!.map((r) => [r.route, r.errors])).toEqual([['GET /api/friends', 1]])

  expect(await read(gaveUpAt + 1, asleep)).toMatchObject({ waking: { gaveUp: 2, stillAsleep: false }, live: { databaseWakes: 1 } })
  // Whoever gave up never came back, but AWS says that the database did wake.
  expect((await read(0, minutes(60, (i) => (i > 20 ? 1 : 0)))).waking!.stillAsleep).toBe(false)
  // It was awake before, which says nothing about now.
  expect((await read(0, minutes(60, (i) => (i < 5 ? 1 : 0)))).waking!.stillAsleep).toBe(true)
})

test('answers that said only that the database is waking are counted by themselves, and not as errors', async () => {
  const row = { kind: 'waking', median: 110, slowest: 130, longest: 140 }
  const told = { ...row, askedAgain: 1, requests: 9, errors: 0, gaveUps: 0, refused: 0, lastAsleep: FROM + 5 * MINUTE, lastReached: 0 }
  const waited = { ...row, askedAgain: 0, requests: 1, errors: 0, gaveUps: 0, refused: 0, longest: 9000, lastAsleep: 0, lastReached: FROM + 6 * MINUTE }
  const read = async (totals: object[]) => {
    const { aws } = fakeAws({ invocations: minutes(60, () => 1) }, { totals, routes: [{ ...told, route: 'GET /api/me' }] })
    return cloudWatch(source, async () => aws).read('hour')
  }
  expect(await read([told])).toMatchObject({ requests: 9, errors: 0, delay: null, routes: [], waking: { askedAgain: 9, waited: null, gaveUp: 0, stillAsleep: true } })
  expect(await read([waited, told])).toMatchObject({ requests: 10, waking: { askedAgain: 9, waited: { requests: 1, longest: 9000 }, stillAsleep: false } })
})

/** Asleep, then what every wake looks like: up to the limit and flat out for five minutes, then idle. */
const wakeAt = (from: number) => ({
  units: (i: number) => (i < from ? 0 : i === from ? 1 : i < from + 6 ? 2 : 0.5),
  percent: (i: number) => (i < from ? 0 : i === from ? 50 : i < from + 6 ? 100 : 25),
  processor: (i: number) => (i < from ? 0 : i < from + 6 ? 100 : 12),
})
const live = async (metrics: Record<string, number[]>, from?: number) =>
  (await cloudWatch(source, async () => fakeAws(metrics, {}, from).aws).read('hour')).live!

test('the owner’s quiet hour: the start-up work after a wake is not a full database', async () => {
  const wake = wakeAt(20)
  const { aws } = fakeAws(
    { invocations: minutes(60, (i) => (i > 19 && i < 24 ? 1 : 0)), units: minutes(60, wake.units), percent: minutes(60, wake.percent), processor: minutes(60, wake.processor) },
    {
      totals: [
        { kind: 'ours', requests: 3, errors: 0, refused: 0, median: 96, slowest: 438, longest: 438, dbRequests: 3, dbMedian: 41, dbSlowest: 328, dbLongest: 328 },
        { kind: 'waking', requests: 1, errors: 0, refused: 0, median: 15200, slowest: 15200, longest: 15200, dbRequests: 1, dbMedian: 14100, dbSlowest: 14100, dbLongest: 14100 },
      ],
    },
  )
  expect(await cloudWatch(source, async () => aws).read('hour')).toMatchObject({
    requests: 4,
    delay: { requests: 3, median: 96, longest: 438 },
    database: { requests: 3, median: 41, longest: 328 },
    waking: { waited: { requests: 1, longest: 15200 } },
    live: { databaseWakes: 1, databaseUnits: 2, databasePercent: 100, databaseFullMinutes: 0 },
  })
})

test('a wake just before the range still explains its first minutes, and is not counted in it', async () => {
  const wake = wakeAt(7)
  const metrics = {
    invocations: minutes(70, () => 1),
    units: minutes(70, wake.units),
    percent: minutes(70, wake.percent),
    processor: minutes(70, wake.processor),
  }
  expect(await live(metrics, FROM - 10 * MINUTE)).toMatchObject({ databaseWakes: 0, databaseFullMinutes: 0 })
})

test('a database that visitors keep busy at its limit is full, once its start-up is over', async () => {
  const busy = {
    invocations: minutes(60, () => 90),
    units: minutes(60, (i) => (i < 5 ? 0 : 2)),
    percent: minutes(60, (i) => (i < 5 ? 0 : 100)),
    processor: minutes(60, (i) => (i < 5 ? 0 : 97)),
  }
  expect(await live(busy)).toMatchObject({ databaseWakes: 1, databaseFullMinutes: 45 })
  // Large but with little to do, busy with nobody there, or full for a moment now and then.
  expect((await live({ ...busy, processor: minutes(60, () => 30) })).databaseFullMinutes).toBe(0)
  expect((await live({ ...busy, invocations: minutes(60, () => 0) })).databaseFullMinutes).toBe(0)
  expect((await live({ ...busy, processor: minutes(60, (i) => (i % 3 ? 40 : 97)) })).databaseFullMinutes).toBe(0)
})

test('a quieter minute now and then doesn’t hide a full database', async () => {
  const full = { invocations: minutes(60, () => 90), units: minutes(60, () => 2), percent: minutes(60, () => 100), processor: minutes(60, () => 97) }
  expect((await live(full)).databaseFullMinutes).toBe(60)
  expect((await live({ ...full, processor: minutes(60, (i) => (i % 5 ? 99 : 78)) })).databaseFullMinutes).toBe(48)
  expect((await live({ ...full, invocations: minutes(60, (i) => (i % 5 ? 90 : 0)) })).databaseFullMinutes).toBe(48)
  // Five in ten minutes are a spell, and five in eleven are not.
  const only = (...at: number[]) => live({ ...full, processor: minutes(60, (i) => (at.includes(i) ? 97 : 20)) })
  expect((await only(10, 12, 14, 16, 19, 40)).databaseFullMinutes).toBe(5)
  expect((await only(10, 12, 14, 16, 20, 40)).databaseFullMinutes).toBe(0)
})

test('a quick route that fails is listed with the slowest ones', async () => {
  const routes = Array.from({ length: 12 }, (_, i) => ({
    route: `GET /api/r${i}`, kind: 'ours', requests: 5, errors: i === 0 ? 1 : 0, median: i, slowest: i * 100, longest: i * 100,
  }))
  const { aws } = fakeAws({}, { routes })
  const stats = await cloudWatch(source, async () => aws).read('hour')
  expect(stats.routes!.map((r) => r.route)).toEqual([11, 10, 9, 8, 7, 6, 5, 4, 0].map((i) => `GET /api/r${i}`))
})

test('addresses that wait for Claude are listed besides the eight slowest, not instead of them', async () => {
  const one = (route: string, slowest: number) => ({ route, kind: 'ours', requests: 1, errors: 0, median: slowest, slowest, longest: slowest })
  const { aws } = fakeAws({}, { routes: [...CLAUDE_ROUTES.map((route) => one(route, 9000)), ...Array.from({ length: 12 }, (_, i) => one(`GET /api/r${i}`, 100 - i))] })
  const stats = await cloudWatch(source, async () => aws).read('hour')
  expect(stats.routes!.map((r) => r.route)).toEqual([...CLAUDE_ROUTES, ...Array.from({ length: 8 }, (_, i) => `GET /api/r${i}`)])
})

test('an address that is slow for many is listed, even behind eight that were slower once', async () => {
  const slow = (route: string, requests: number, slowest: number) => ({ route, kind: 'ours', requests, errors: 0, gaveUps: 0, median: 400, slowest, longest: slowest })
  const { aws } = fakeAws({}, { routes: [...Array.from({ length: 9 }, (_, i) => slow(`GET /api/once${i}`, 1, 9000 - i)), slow('GET /api/often', 300, 900)] })
  const stats = await cloudWatch(source, async () => aws).read('hour')
  expect(stats.routes!.map((r) => r.route)).toEqual([...Array.from({ length: 8 }, (_, i) => `GET /api/once${i}`), 'GET /api/often'])
})

test('a quiet hour is zeros, not an error', async () => {
  const { aws } = fakeAws({}, {})
  const stats = await cloudWatch(source, async () => aws).read('hour')
  expect(stats).toMatchObject({ requests: 0, errors: 0, refused: 0, delay: null, database: null, waking: null, routes: [], notes: [] })
  expect(stats.live).toEqual({ copies: 0, turnedAway: 0, databaseWakes: null, databaseUnits: null, databasePercent: null, databaseFullMinutes: 0 })
})

test('without permission to read the log, AWS’s own counts still show and the tab says what to add', async () => {
  const { aws } = fakeAws({ invocations: [7], crashes: [1], throttles: [2] }, {})
  aws.startQuery = async () => Promise.reject(refusal('AccessDeniedException'))
  const stats = await cloudWatch(source, async () => aws).read('day')
  expect(stats).toMatchObject({ requests: 7, errors: 1, refused: null, delay: null, waking: null, routes: null, live: { turnedAway: 2 } })
  expect(stats.notes).toHaveLength(1)
  expect(stats.notes[0]).toContain('logs:StartQuery')
  expect(JSON.stringify(stats)).not.toContain('123456789012')
})

test('without permission to read metrics, the log still shows', async () => {
  const { aws } = fakeAws({}, { totals: [{ kind: 'ours', requests: 4, errors: 0, refused: 0, median: 5, slowest: 9, longest: 9, dbRequests: 0 }] })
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
  expect(asked.metrics[0].MetricDataQueries!.map((q) => q.Id)).toEqual(['units', 'percent', 'processor'])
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
