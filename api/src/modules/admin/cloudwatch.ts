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
import type { Delay, ServerRange, ServerStats } from '@shared/contracts/admin'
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

// Points AWS adds up for us are small enough not to lose much at the edges of the range.
const STEP_SECONDS: Record<ServerRange, number> = { hour: 60, day: 300, week: 3600 }

function metricQueries({ functionName, cluster }: Source, range: ServerRange): MetricDataQuery[] {
  const of =
    (Namespace: string, Name: string, Value: string) =>
    (Id: string, MetricName: string, Stat: string, Period = STEP_SECONDS[range]): MetricDataQuery => ({
      Id,
      MetricStat: { Metric: { Namespace, MetricName, Dimensions: [{ Name, Value }] }, Stat, Period },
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
          // Percentiles can't be added up, so these cover the whole range in one point.
          lambda('median', 'Duration', 'p50', RANGE_SECONDS[range]),
          lambda('slowest', 'Duration', 'p95', RANGE_SECONDS[range]),
        ]
      : []),
    database('units', 'ServerlessDatabaseCapacity', 'Maximum'),
    database('percent', 'ACUUtilization', 'Maximum'),
  ]
}

const LINES = `fields case(status >= 500, 1, 0) as failed, case(status = 429, 1, 0) as turnedAway
| filter ispresent(route) and route not in ${JSON.stringify(IGNORED_ROUTES)} and route not like '${UNKNOWN_ADDRESS}'`
const COMMON = 'count(*) as requests, sum(failed) as errors, pct(ms, 50) as median, pct(ms, 95) as slowest'
const TOTALS = `${LINES}
| stats ${COMMON}, sum(turnedAway) as refused, pct(dbMs, 50) as dbMedian, pct(dbMs, 95) as dbSlowest`
const ROUTES = `${LINES}
| stats ${COMMON} by route`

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
const delay = (median?: string | number, slowest?: string | number): Delay | null =>
  median === undefined || slowest === undefined ? null : { median: whole(median), slowest: whole(slowest) }

/**
 * Reads the free Lambda and Aurora metrics, and the line `measureRequests` logs for each request.
 * Neither touches the database, so reading them never wakes it.
 */
export function cloudWatch(source: Source, connectTo = connect): ServerNumbers {
  let connection: Promise<Aws> | undefined

  async function readMetrics(aws: Aws, range: ServerRange, StartTime: Date, EndTime: Date) {
    const { MetricDataResults = [] } = await aws.metrics({
      StartTime,
      EndTime,
      MetricDataQueries: metricQueries(source, range),
    })
    return new Map(MetricDataResults.map((r) => [r.Id!, r.Values ?? []]))
  }

  async function readLog(aws: Aws, start: Date, end: Date) {
    const range = {
      logGroupName: source.logGroup,
      startTime: start.getTime() / 1000,
      endTime: end.getTime() / 1000,
    }
    const [[totals], routes] = await Promise.all([
      runLogQuery(aws, { ...range, queryString: TOTALS }),
      runLogQuery(aws, { ...range, queryString: ROUTES }),
    ])
    return { totals: totals ?? {}, routes }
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
        readMetrics(aws, range, start, end).catch((error: unknown) => {
          const why = refused(error)
            ? 'AWS’s own counts can’t be read. Give the API’s role cloudwatch:GetMetricData.'
            : `AWS’s own counts couldn’t be read just now (${reason(error)}). Try again in a minute.`
          notes.push(`${why} Until then, crashes, timeouts and requests AWS turned away are missing below.`)
        }),
        source.logGroup
          ? readLog(aws, start, end).catch((error: unknown) => {
              const why = refused(error)
                ? 'The request log can’t be read. Give the API’s role logs:StartQuery and logs:GetQueryResults on its own log group.'
                : reason(error) === 'QueryTimeout'
                  ? 'The request log took too long to search. Try a shorter range.'
                  : `The request log couldn’t be read just now (${reason(error)}). Try again in a minute.`
              notes.push(`${why} Until then, errors counts only crashes and timeouts, and refused only what AWS turned away.`)
            })
          : undefined,
      ])

      const points = (id: string) => metrics?.get(id) ?? []
      const sum = (id: string) => points(id).reduce((total, n) => total + n, 0)
      const highest = (id: string) => (points(id).length ? Math.max(...points(id)) : undefined)
      const counted = metrics && source.functionName
      const totals = log?.totals
      /** Our own count plus AWS's. If one of them is missing, the other is still worth showing. */
      const both = (ours: string | undefined, theirs: string) =>
        counted || totals ? whole(ours) + (counted ? sum(theirs) : 0) : null

      return {
        source: 'cloudwatch',
        readAt: readAt.toISOString(),
        since: start.toISOString(),
        requests: totals ? whole(totals.requests) : counted ? sum('invocations') : null,
        delay: totals ? delay(totals.median, totals.slowest) : delay(highest('median'), highest('slowest')),
        errors: both(totals?.errors, 'crashes'),
        refused: both(totals?.refused, 'throttles'),
        database: delay(totals?.dbMedian, totals?.dbSlowest),
        routes: log
          ? worthALook(
              log.routes.map((r) => ({
                route: r.route ?? 'unknown address',
                requests: whole(r.requests),
                errors: whole(r.errors),
                median: whole(r.median),
                slowest: whole(r.slowest),
              })),
            )
          : null,
        live: metrics
          ? {
              copies: counted ? (highest('copies') ?? 0) : null,
              databaseUnits: highest('units') ?? null,
              databasePercent: highest('percent') ?? null,
            }
          : null,
        notes,
      }
    },
  }
}
