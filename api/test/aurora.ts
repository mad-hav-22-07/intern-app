import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { Field, SqlParameter } from '@aws-sdk/client-rds-data'
import { PGlite, types } from '@electric-sql/pglite'
import { openAuroraDb } from '../src/db/client'

const HINTS: Record<string, number> = {
  UUID: types.UUID,
  JSON: types.JSON,
  DATE: types.DATE,
  TIMESTAMP: types.TIMESTAMP,
}

function toParam({ value, typeHint }: SqlParameter): [type: number, value: unknown] {
  const [[kind, raw]] = Object.entries(value!)
  if (kind === 'isNull') return [0, null]
  if (typeHint) return [HINTS[typeHint], raw]
  const type = { stringValue: types.TEXT, longValue: types.INT8, doubleValue: types.FLOAT8, booleanValue: types.BOOL }[kind]
  return [type!, raw]
}

function toField(value: unknown): Field {
  if (value === null) return { isNull: true }
  if (typeof value === 'boolean') return { booleanValue: value }
  if (typeof value === 'number') return Number.isInteger(value) ? { longValue: value } : { doubleValue: value }
  if (value instanceof Date) return { stringValue: value.toISOString() }
  return { stringValue: typeof value === 'string' ? value : JSON.stringify(value) }
}

/**
 * An empty database behind the real AWS client and a stand-in for the RDS Data API. It is as strict
 * about types, and the size of a statement, a row and a response, as Aurora.
 */
export async function openTestAurora() {
  const pg = await PGlite.create()
  let refusals = 0
  let awakeFor = 0
  let lastTurn = Promise.resolve()
  let endTransaction = () => {}

  // PGlite has one connection, so everything else waits for an open transaction.
  async function takeTurn() {
    const before = lastTurn
    let done = () => {}
    lastTurn = new Promise((resolve) => (done = resolve))
    await before
    return done
  }

  async function execute(sql: string, parameters: SqlParameter[] = []) {
    if (sql.length > 65_536) throw new Error('The statement is over 65,536 characters')
    const params = parameters.map(toParam)
    const { rows, fields } = await pg.query<unknown[]>(
      sql.replace(/(?<!:):(\d+)/g, '$$$1'),
      params.map(([, value]) => value),
      { rowMode: 'array', paramTypes: params.map(([type]) => type), parsers: { [types.DATE]: String } },
    )
    const reply = {
      records: rows.map((row) => row.map(toField)),
      columnMetadata: fields.map(({ name }) => ({ name })),
    }
    if (rows.some((row) => Buffer.byteLength(row.map(String).join('')) > 64 * 1024)) {
      throw new Error('Database returned a row over 64 KB')
    }
    if (Buffer.byteLength(JSON.stringify(reply.records)) > 1024 * 1024) {
      throw new Error('Database returned more than the allowed response size limit')
    }
    return reply
  }

  async function answer(path: string, { sql, parameters, transactionId }: { sql: string; parameters?: SqlParameter[]; transactionId?: string }) {
    if (path === '/BeginTransaction') {
      endTransaction = await takeTurn()
      await pg.exec('begin')
      return { transactionId: 't' }
    }
    if (path === '/Execute') {
      if (transactionId) return execute(sql, parameters)
      const done = await takeTurn()
      return execute(sql, parameters).finally(done)
    }
    await pg.exec(path === '/CommitTransaction' ? 'commit' : 'rollback')
    endTransaction()
    return {}
  }

  const server = createServer(async (request, response) => {
    const body = JSON.parse(Buffer.concat(await request.toArray()).toString())
    const refuse = (type: string, message: string) =>
      response.writeHead(400, { 'x-amzn-errortype': type }).end(JSON.stringify({ message }))
    if (awakeFor > 0) awakeFor--
    else if (refusals > 0) {
      refusals--
      return refuse('DatabaseResumingException', 'The Aurora DB instance is resuming after being auto-paused.')
    }
    try {
      response.end(JSON.stringify(await answer(request.url!, body)))
    } catch (error) {
      refuse('DatabaseErrorException', String(error))
    }
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))

  Object.assign(process.env, {
    AWS_ENDPOINT_URL_RDS_DATA: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    AWS_REGION: 'ap-south-1',
    AWS_ACCESS_KEY_ID: 'test',
    AWS_SECRET_ACCESS_KEY: 'test',
  })
  const db = await openAuroraDb({ database: 'd', resourceArn: 'r', secretArn: 's' })
  return {
    db,
    /** Refuses the next few calls, as Aurora does while it wakes up, or those that come `after` some more. */
    sleep: (calls: number, after = 0) => {
      refusals = calls
      awakeFor = after
    },
    refusalsLeft: () => refusals,
    close: async () => {
      server.closeAllConnections()
      await pg.close()
    },
  }
}
