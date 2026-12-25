import type {
  GetMetricDataCommandInput,
  GetMetricDataCommandOutput,
  MetricDataQuery,
} from '@aws-sdk/client-cloudwatch'
import type {
  GetQueryResultsCommandInput,
  GetQueryResultsCommandOutput,
  StartQueryCommandInput,
  StartQueryCommandOutput,
} from '@aws-sdk/client-cloudwatch-logs'
import { CLAUDE_ROUTES, type Delay, type ServerRange } from '@shared/contracts/admin'
import { UNKNOWN_ADDRESS } from '../../traffic'
import { IGNORED_ROUTES, RANGE_SECONDS, worthALook, type ServerNumbers } from './memory'

export type Aws = {
  metrics: (input: GetMetricDataCommandInput) => Promise<GetMetricDataCommandOutput>
  startQuery: (input: StartQueryCommandInput) => Promise<StartQueryCommandOutput>
  queryResults: (input: GetQueryResultsCommandInput) => Promise<GetQueryResultsCommandOutput>
}

type Source = { functionName?: string; logGroup?: string; cluster: string }

/** The API may take 30 seconds to answer on AWS, and the site waits 40. */
const GIVE_UP_MS = 18_000
const POLL_MS = 500

/** Loaded the first time an admin opens the tab, so it doesn't slow a new copy's start. */
async function connect(): Promise<Aws> {
  const [{ CloudWatchClient, GetMetricDataCommand }, logs] = await Promise.all([
    import('@aws-sdk/client-cloudwatch'),
    import('@aws-sdk/client-cloudwatch-logs'),
  ])
  const metricsClient = new CloudWatchClient()
  const logsClient = new logs.CloudWatchLogsClient()
  const giveUp = () => ({ abortSignal: AbortSignal.timeout(GIVE_UP_MS) })
  return {
    metrics: (input) => metricsClient.send(new GetMetricDataCommand(input), giveUp()),
    startQuery: (input) => logsClient.send(new logs.StartQueryCommand(input), giveUp()),
    queryResults: (input) => logsClient.send(new logs.GetQueryResultsCommand(input), giveUp()),
  }
}

/** Only AWS's error name, because its message holds the account number. */
const reason = (error: unknown) => (error instanceof Error ? error.name : 'unknown error')
const refused = (error: unknown) => reason(error).startsWith('AccessDenied')

const MINUTE_MS = 60_000

function metricQueries({ functionName, cluster }: Source): MetricDataQuery[] {
  const of =
    (Namespace: string, Name: string, Value: string) =>
    (Id: string, MetricName: string, Stat: string): MetricDataQuery => ({
      Id,
      MetricStat: { Metric: { Namespace, MetricName, Dimensions: [{ Name, Value }] }, Stat, Period: 60 },
    })
  const database = of('AWS/RDS', 'DBClusterIdentifier', cluster)
  const lambda = functionName && of('AWS/Lambda', 'FunctionName', functionName)
  return [
    ...(lambda
      ? [
          lambda('invocations', 'Invocations', 'Sum'),
          lambda('crashes', 'Errors', 'Sum'),
          lambda('throttles', 'Throttles', 'Sum'),
          lambda('copies', 'ConcurrentExecutions', 'Maximum'),
        ]
      : []),
    database('units', 'ServerlessDatabaseCapacity', 'Maximum'),
    database('percent', 'ACUUtilization', 'Maximum'),
    // Of the most the database may grow to, not of the size it has.
    database('processor', 'CPUUtilization', 'Maximum'),
  ]
}

/** The number for each minute that has one, by when the minute began. */
type Minutes = Map<number, number>

/**
 * After every wake Aurora grows to its limit and works flat out for 2 to 5 minutes, measured on the live
 * site with almost no requests. It is getting itself ready, so twice that long doesn't count.
 */
const START_UP_MS = 10 * MINUTE_MS
const FULL_PERCENT = 80

/** Visitors come unevenly, so a full database has quieter minutes too. */
const FULL_MINUTES = 5
const FULL_WITHIN_MS = 10 * MINUTE_MS

/** How many of these minutes lie in a spell of ten with at least five of them. */
function minutesInSpells(full: number[]) {
  const inSpell = new Set<number>()
  full.forEach((from, i) => {
    const spell = full.slice(i, i + FULL_MINUTES)
    if (spell.length === FULL_MINUTES && spell.at(-1)! - from < FULL_WITHIN_MS) spell.forEach((at) => inSpell.add(at))
  })
  return inSpell.size
}

/** Reads from `START_UP_MS` before `start`, to know whether the first minutes still belong to a wake. */
function databaseAtWork(points: (id: string) => Minutes, start: number, end: number) {
  const [units, percent, processor, requests] = ['units', 'percent', 'processor', 'invocations'].map(points)
  let wakes = 0
  let wokeAt = -Infinity
  let asleep = false
  const full: number[] = []
  for (let at = start - START_UP_MS; at < end; at += MINUTE_MS) {
    const size = units.get(at)
    if (size === undefined) continue
    if (size > 0 && asleep) {
      wokeAt = at
      if (at >= start) wakes++
    }
    asleep = size === 0
    const busy = percent.get(at)! > FULL_PERCENT && processor.get(at)! > FULL_PERCENT && requests.has(at)
    if (busy && at >= start && at - wokeAt >= START_UP_MS) full.push(at)
  }
  return { wakes, fullMinutes: minutesInSpells(full) }
}

// Lines from before `wakeMs` was logged can't say that the database woke, so waiting over 3 seconds for it
// counts as that: nothing else took so long then. `dbMs > 3000` can go a week, the longest range, after
// `wakeMs` is live.
const LINES = `fields toMillis(@timestamp) as at, case(ispresent(waking), 0, status >= 500, 1, 0) as failed, case(ispresent(waking), 1, 0) as askedAgain, case(status = 429, 1, 0) as slowedDown,
  case(status < 500, 0, ispresent(wakeFailed), 1, 0) as gaveUp, case(ispresent(waking), at, status < 500, 0, ispresent(wakeFailed), at, 0) as asleepAt,
  case(wakeMs > 0, 'waking', ${CLAUDE_ROUTES.map((route) => `route = '${route}', 'claude'`).join(', ')}, ispresent(wakeMs), 'ours', dbMs > 3000, 'waking', 'ours') as kind
| filter ispresent(route) and route not in ${JSON.stringify(IGNORED_ROUTES)} and route not like '${UNKNOWN_ADDRESS}'`
const COMMON =
  'count(*) as requests, sum(failed) as errors, sum(gaveUp) as gaveUps, pct(ms, 50) as median, pct(ms, 95) as slowest, max(ms) as longest'
const TOTALS = `${LINES}
| fields case(asleepAt > 0, 0, failed = 1, 0, ispresent(wakeFailed), 0, ispresent(dbMs), at, 0) as reachedAt
| stats ${COMMON}, max(asleepAt) as lastAsleep, max(reachedAt) as lastReached, sum(slowedDown) as refused, count(dbMs) as dbRequests, pct(dbMs, 50) as dbMedian,
  pct(dbMs, 95) as dbSlowest, max(dbMs) as dbLongest by kind, askedAgain`
const ROUTES = `${LINES}
| stats ${COMMON} by route, kind`

type LogRow = Record<string, string | undefined>

async function runLogQuery(aws: Aws, input: StartQueryCommandInput): Promise<LogRow[]> {
  const { queryId } = await aws.startQuery(input)
  const giveUpAt = Date.now() + GIVE_UP_MS
  while (Date.now() < giveUpAt) {
    const { status, results = [] } = await aws.queryResults({ queryId })
    if (status === 'Complete') {
      return results.map((fields) => Object.fromEntries(fields.map((f) => [f.field, f.value])))
    }
    if (status !== 'Running' && status !== 'Scheduled') break
    await new Promise((resolve) => setTimeout(resolve, POLL_MS))
  }
  throw Object.assign(new Error('The log query did not finish'), { name: 'QueryTimeout' })
}

const whole = (value: string | number | undefined) => Math.round(Number(value ?? 0))
const delay = (requests?: string, median?: string, slowest?: string, longest?: string): Delay | null =>
  median === undefined
    ? null
    : { requests: whole(requests), median: whole(median), slowest: whole(slowest), longest: whole(longest) }
const delayOf = (row?: LogRow) => delay(row?.requests, row?.median, row?.slowest, row?.longest)
const total = (rows: LogRow[], field: string) => rows.reduce((sum, row) => sum + whole(row[field]), 0)

/** A route has two rows if some of its requests waited for the database to wake. */
function byRoute(rows: LogRow[]) {
  return [...new Set(rows.map((r) => r.route!))].map((route) => {
    const own = rows.filter((r) => r.route === route)
    return {
      route,
      requests: total(own, 'requests'),
      errors: total(own, 'errors') - total(own, 'gaveUps'),
      delay: delayOf(own.find((r) => r.kind !== 'waking')),
    }
  })
}

/**
 * Reads the free Lambda and Aurora metrics, and the line `measureRequests` logs for each request.
 * Neither touches the database, so reading them never wakes it.
 */
export function cloudWatch(source: Source, connectTo = connect): ServerNumbers {
  let connection: Promise<Aws> | undefined

  async function readMetrics(aws: Aws, start: Date, EndTime: Date) {
    const { MetricDataResults = [] } = await aws.metrics({
      StartTime: new Date(start.getTime() - START_UP_MS),
      EndTime,
      MetricDataQueries: metricQueries(source),
    })
    return new Map(
      MetricDataResults.map((r): [string, Minutes] => [
        r.Id!,
        new Map((r.Timestamps ?? []).map((at, i) => [at.getTime(), r.Values![i]])),
      ]),
    )
  }

  async function readLog(aws: Aws, start: Date, end: Date) {
    const range = {
      logGroupName: source.logGroup,
      startTime: start.getTime() / 1000,
      endTime: end.getTime() / 1000,
    }
    const [totals, routes] = await Promise.all([
      runLogQuery(aws, { ...range, queryString: TOTALS }),
      runLogQuery(aws, { ...range, queryString: ROUTES }),
    ])
    return { totals, routes }
  }

  return {
    // The log line is the record.
    record: () => {},

    async read(range) {
      const readAt = new Date()
      const end = new Date(Math.floor(readAt.getTime() / 60_000) * 60_000)
      const start = new Date(end.getTime() - RANGE_SECONDS[range] * 1000)
      const aws = await (connection ??= connectTo())
      const notes: string[] = []

      if (!source.functionName) {
        notes.push('Requests, crashes and copies can’t be counted, because AWS_LAMBDA_FUNCTION_NAME isn’t set. Lambda sets it by itself, so this server isn’t running there.')
      }
      if (!source.logGroup) {
        notes.push('Failed and slow addresses, and time spent on the database, can’t be shown, because AWS_LAMBDA_LOG_GROUP_NAME isn’t set.')
      }
      const [metrics, log] = await Promise.all([
        readMetrics(aws, start, end).catch((error: unknown) => {
          const why = refused(error)
            ? 'AWS’s own counts can’t be read. Give the API’s role cloudwatch:GetMetricData.'
            : `AWS’s own counts couldn’t be read just now (${reason(error)}). Try again in a minute.`
          notes.push(`${why} Until then, crashes and timeouts are missing from the errors below.`)
        }),
        source.logGroup
          ? readLog(aws, start, end).catch((error: unknown) => {
              const why = refused(error)
                ? 'The request log can’t be read. Give the API’s role logs:StartQuery and logs:GetQueryResults on its own log group.'
                : reason(error) === 'QueryTimeout'
                  ? 'The request log took too long to search. Try a shorter range.'
                  : `The request log couldn’t be read just now (${reason(error)}). Try again in a minute.`
              notes.push(`${why} Until then, errors counts only crashes and timeouts.`)
            })
          : undefined,
      ])

      const points = (id: string): Minutes => metrics?.get(id) ?? new Map()
      const inRange = (id: string) => [...points(id)].filter(([at]) => at >= start.getTime()).map(([, n]) => n)
      const sum = (id: string) => inRange(id).reduce((sum, n) => sum + n, 0)
      const highest = (id: string) => inRange(id).reduce<number | null>((most, n) => Math.max(most ?? 0, n), null)
      const counted = metrics && source.functionName
      const totals = log?.totals
      const ours = totals?.find((r) => r.kind === 'ours')
      const met = totals?.filter((r) => r.kind === 'waking') ?? []
      const askedAgain = met.find((r) => whole(r.askedAgain))
      const waited = met.find((r) => !whole(r.askedAgain))
      const last = (field: string) => Math.max(0, ...(totals ?? []).map((r) => whole(r[field])))
      const asleepAt = last('lastAsleep')
      const stillAsleep = asleepAt > last('lastReached') && ![...points('units')].some(([at, size]) => at > asleepAt && size > 0)
      const atWork = databaseAtWork(points, start.getTime(), end.getTime())

      return {
        source: 'cloudwatch',
        readAt: readAt.toISOString(),
        since: start.toISOString(),
        requests: totals ? total(totals, 'requests') : counted ? sum('invocations') : null,
        delay: delayOf(ours),
        // Our own count plus AWS's. If one of them is missing, the other is still worth showing.
        errors: counted || totals ? total(totals ?? [], 'errors') + (counted ? sum('crashes') : 0) : null,
        refused: totals ? total(totals, 'refused') : null,
        database: delay(ours?.dbRequests, ours?.dbMedian, ours?.dbSlowest, ours?.dbLongest),
        waking: met.length
          ? { askedAgain: whole(askedAgain?.requests), waited: delayOf(waited), gaveUp: whole(waited?.gaveUps), stillAsleep }
          : null,
        routes: log ? worthALook(byRoute(log.routes)) : null,
        live: metrics
          ? {
              copies: counted ? (highest('copies') ?? 0) : null,
              turnedAway: counted ? sum('throttles') : null,
              // A request that waited can be in the log minutes before the wake is in the metrics.
              databaseWakes: highest('units') === null ? null : atWork.wakes || (met.length && !stillAsleep ? 1 : 0),
              databaseUnits: highest('units'),
              databasePercent: highest('percent'),
              databaseFullMinutes: counted ? atWork.fullMinutes : null,
            }
          : null,
        notes,
      }
    },
  }
}
