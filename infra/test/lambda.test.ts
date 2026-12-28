import type { APIGatewayProxyEvent, APIGatewayProxyEventV2, Context } from 'aws-lambda'
import { createHash, createSign, generateKeyPairSync, randomUUID } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import http, { createServer } from 'node:http'
import https from 'node:https'
import { syncBuiltinESMExports } from 'node:module'
import type { AddressInfo } from 'node:net'
import { Writable } from 'node:stream'
import { brotliDecompressSync, gunzipSync } from 'node:zlib'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { openTestAurora } from '../../api/test/aurora'
import { eventsOf, messageOf, streamOf } from '../../api/test/claude'
import { migrateAurora } from '../../api/src/db/client'
import { CONTENT_SECURITY_POLICY } from '../content-security-policy'

/* The built file that goes to Lambda, with only the database and Cognito's public keys replaced. */

const POOL = 'ap-south-1_Test00000'
const CLIENT = 'client1'
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const forged = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey

const keysAsked: string[] = []
const keys = createServer((request, response) => {
  keysAsked.push(request.url!)
  response.end(JSON.stringify({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' }] }))
})

type Handler = (event: APIGatewayProxyEventV2 | APIGatewayProxyEvent, out: Writable, context: Context) => Promise<void>
let handler: Handler

/* What Lambda gives a function that streams, from its own source: https://github.com/aws/aws-lambda-nodejs-runtime-interface-client */
const STREAMS = Symbol('streams')
const HTTP = 'application/vnd.awslambda.http-integration-response'

/** The other end of the function's address. It gets the status and headers as JSON, eight zero bytes, then the body. */
class Wire extends Writable {
  type = ''
  parts: { at: number; bytes: Buffer }[] = []
  beforeFirstWrite?: () => void
  override _write(chunk: Buffer, _encoding: string, done: () => void) {
    this.parts.push({ at: performance.now(), bytes: chunk })
    done()
  }
  // Only a write sends the head, never `end`, so an empty reply that isn't written has no status.
  override write(...given: unknown[]): boolean {
    const first = this.beforeFirstWrite
    this.beforeFirstWrite = undefined
    first?.()
    return super.write(...(given as [Buffer]))
  }
}
const awslambda = {
  streamifyResponse: (streams: object) => Object.assign(streams, { [STREAMS]: true }),
  HttpResponseStream: {
    from(out: Wire, head: object) {
      out.type = HTTP
      out.beforeFirstWrite = () => {
        out.write(JSON.stringify(head))
        out.write(new Uint8Array(8))
      }
      return out
    },
  },
}

type Reply = { statusCode: number; headers: Record<string, string>; body: string; bytes: Buffer }
function readReply(out: Wire): Reply {
  expect(out).toMatchObject({ type: HTTP, writableFinished: true })
  const all = Buffer.concat(out.parts.map((part) => part.bytes))
  const end = all.indexOf(Buffer.alloc(8))
  const { statusCode, headers, ...rest } = JSON.parse(all.subarray(0, end).toString())
  expect(rest).toEqual({})
  for (const value of Object.values(headers)) expect(value).toBeTypeOf('string')
  // Lambda sends the body in pieces of its own, so a length or a connection from us would be wrong.
  expect(Object.keys(headers).filter((name) => /^(content-length|transfer-encoding|connection|keep-alive)$/i.test(name))).toEqual([])
  const bytes = all.subarray(end + 8)
  return { statusCode, headers, body: bytes.toString(), bytes }
}

const keySecret = 'arn:aws:secretsmanager:ap-south-1:000000000000:secret:internappClaudeKey'
const secrets = createServer(async (request, response) => {
  const { SecretId } = JSON.parse(Buffer.concat(await request.toArray()).toString())
  response.end(JSON.stringify(SecretId === keySecret ? { SecretString: 'sk-ant-live' } : {}))
})

let aurora: Awaited<ReturnType<typeof openTestAurora>>
const realRequest = https.request

beforeAll(async () => {
  aurora = await openTestAurora()
  await migrateAurora(aurora.db)
  await new Promise<void>((resolve) => keys.listen(0, '127.0.0.1', resolve))
  await new Promise<void>((resolve) => secrets.listen(0, '127.0.0.1', resolve))
  const { port } = keys.address() as AddressInfo
  https.request = ((url: URL | string, options: http.RequestOptions, answer: (r: http.IncomingMessage) => void) => {
    const { hostname, pathname } = new URL(url)
    return http.request(`http://127.0.0.1:${port}/${hostname}${pathname}`, options, answer)
  }) as typeof https.request
  syncBuiltinESMExports()
  Object.assign(process.env, {
    COGNITO_USER_POOL_ID: POOL,
    COGNITO_CLIENT_ID: CLIENT,
    DB_NAME: 'internapp',
    DB_CLUSTER_ARN: 'arn:aws:rds:ap-south-1:000000000000:cluster:test',
    DB_SECRET_ARN: 'arn:aws:secretsmanager:ap-south-1:000000000000:secret:test',
    CLAUDE_KEY_SECRET_ARN: keySecret,
    AWS_ENDPOINT_URL_SECRETS_MANAGER: `http://127.0.0.1:${(secrets.address() as AddressInfo).port}`,
    ANTHROPIC_API_KEY: '',
    AWS_LAMBDA_FUNCTION_NAME: 'internapp-app-Api',
    AWS_LAMBDA_LOG_GROUP_NAME: 'internapp-app-ApiLogs',
  })
  Object.assign(globalThis, { awslambda })
  const built = '../../dist-api/lambda.mjs'
  ;({ handler } = await import(built))
})
afterAll(async () => {
  https.request = realRequest
  syncBuiltinESMExports()
  keys.closeAllConnections()
  keys.close()
  secrets.closeAllConnections()
  secrets.close()
  await aurora.close()
})

const encoded = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')

function login(roll: string, changes: object = {}, key = privateKey) {
  const now = Math.floor(Date.now() / 1000)
  const claims = {
    sub: `00000000-0000-4000-8000-${createHash('sha256').update(roll).digest('hex').slice(0, 12)}`,
    iss: `https://cognito-idp.ap-south-1.amazonaws.com/${POOL}`,
    aud: CLIENT,
    token_use: 'id',
    email: `${roll}@smail.iitm.ac.in`,
    email_verified: true,
    name: 'Asha Rao',
    iat: now,
    exp: now + 3600,
    ...changes,
  }
  const text = `${encoded({ kid: 'k1', alg: 'RS256' })}.${encoded(claims)}`
  return `${text}.${createSign('RSA-SHA256').update(text).sign(key, 'base64url')}`
}

type Asked = { token?: string; body?: object; headers?: Record<string, string>; to?: Handler }

function queryOf(search: string) {
  const query: Record<string, string[]> = {}
  for (const [name, value] of new URLSearchParams(search)) (query[name] ??= []).push(value)
  return query
}

/** One request as Lambda gets it from the function's address. */
async function send(method: string, path: string, { token, body, headers, to = handler }: Asked = {}, out = new Wire()) {
  const [rawPath, rawQueryString = ''] = path.split('?')
  const text = body && JSON.stringify(body)
  const event: APIGatewayProxyEventV2 = {
    version: '2.0',
    routeKey: '$default',
    rawPath,
    rawQueryString,
    // Lambda puts a comma between values of the same name.
    ...(rawQueryString && {
      queryStringParameters: Object.fromEntries(Object.entries(queryOf(rawQueryString)).map(([name, values]) => [name, values.join(',')])),
    }),
    headers: {
      host: 'abc.lambda-url.ap-south-1.on.aws',
      'x-amz-content-sha256': createHash('sha256').update(text ?? '').digest('hex'),
      'x-forwarded-for': '203.0.113.7',
      'x-forwarded-proto': 'https',
      ...(token && { 'x-login': `Bearer ${token}` }),
      ...(text && { 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(text)) }),
      ...headers,
    },
    requestContext: {
      accountId: 'anonymous',
      apiId: 'abc',
      domainName: 'abc.lambda-url.ap-south-1.on.aws',
      domainPrefix: 'abc',
      http: { method, path: rawPath, protocol: 'HTTP/1.1', sourceIp: '203.0.113.7', userAgent: 'Mozilla/5.0' },
      requestId: randomUUID(),
      routeKey: '$default',
      stage: '$default',
      time: '31/Dec/2026:10:00:00 +0000',
      timeEpoch: 1798711200000,
    },
    // Lambda sends a body that isn't plain text as base64, and may do so for any body.
    ...(text && { body: Buffer.from(text).toString('base64') }),
    isBase64Encoded: Boolean(text),
  }
  await to(event, out, { awsRequestId: randomUUID() } as Context)
  return readReply(out)
}

const SITE = 'prep.tensors.in'
const inCapitals = (name: string) => name.replace(/(^|-)[a-z]/g, (part) => part.toUpperCase())

/**
 * The same request as API Gateway gives it to Lambda: header names as the browser wrote them, and everything twice.
 * https://docs.aws.amazon.com/apigateway/latest/developerguide/set-up-lambda-proxy-integrations.html
 */
async function sendToSite(method: string, address: string, { token, body, headers, to = handler }: Asked = {}, out = new Wire()) {
  const [path, search = ''] = address.split('?')
  const text = body && JSON.stringify(body)
  const single = {
    Host: SITE,
    'X-Forwarded-For': '203.0.113.7',
    ...(token && { 'x-login': `Bearer ${token}` }),
    ...(text && { 'Content-Type': 'application/json' }),
    ...Object.fromEntries(Object.entries(headers ?? {}).map(([name, value]) => [inCapitals(name), value])),
  }
  const query = queryOf(search)
  const event = {
    resource: path === '/' ? '/' : '/{proxy+}',
    path,
    httpMethod: method,
    headers: single,
    multiValueHeaders: Object.fromEntries(Object.entries(single).map(([name, value]) => [name, [value]])),
    queryStringParameters: search ? Object.fromEntries(Object.entries(query).map(([name, values]) => [name, values.at(-1)!])) : null,
    multiValueQueryStringParameters: search ? query : null,
    pathParameters: path === '/' ? null : { proxy: path.slice(1) },
    stageVariables: null,
    requestContext: {
      accountId: '000000000000', apiId: 'a1', authorizer: null, domainName: SITE, domainPrefix: 'prep', httpMethod: method,
      identity: { sourceIp: '203.0.113.7', userAgent: 'Mozilla/5.0' } as APIGatewayProxyEvent['requestContext']['identity'],
      path, protocol: 'HTTP/1.1', requestId: randomUUID(), requestTimeEpoch: 1798711200000, resourceId: 'r1',
      resourcePath: path === '/' ? '/' : '/{proxy+}', stage: 'live',
    },
    body: text ?? null,
    isBase64Encoded: false,
  } satisfies APIGatewayProxyEvent
  await to(event, out, { awsRequestId: randomUUID() } as Context)
  return readReply(out)
}

async function ask(method: string, path: string, asked?: Asked) {
  const reply = await send(method, path, asked)
  return { status: reply.statusCode, headers: reply.headers, body: reply.body ? JSON.parse(reply.body) : null }
}

test('the handler is marked as one that streams, or Lambda would call it the other way', () => {
  expect(Object.getOwnPropertyDescriptor(handler, STREAMS)?.value).toBe(true)
})

test('health answers without a login or the database', async () => {
  aurora.sleep(100)
  expect(await ask('GET', '/api/health')).toMatchObject({ status: 200, body: { ok: true } })
  aurora.sleep(0)
})

test('a student signs in with a token Cognito signed', async () => {
  const me = await ask('GET', '/api/me', { token: login('zz24b101') })
  expect(me).toMatchObject({ status: 200, body: { profile: { name: 'Asha Rao', rollNo: 'ZZ24B101' } } })
  expect(keysAsked).toEqual([`/cognito-idp.ap-south-1.amazonaws.com/${POOL}/.well-known/jwks.json`])
})

test('a saved change with a body is there on the next request', async () => {
  const token = login('zz24b102')
  const title = 'Résumé 🙂 for Optiver'
  const posted = await ask('POST', '/api/forum/posts', {
    token,
    body: { title, body: 'How long is the first round?', topic: 'general', flair: 'Question', isAnonymous: false },
  })
  expect(posted.body).toMatchObject({ title })
  const found = await ask('GET', '/api/forum/posts?q=optiver', { token })
  expect(JSON.stringify(found.body)).toContain(title)
})

test('a search with a comma in it stays one search', async () => {
  const reply = await ask('GET', '/api/forum/posts?q=optiver,+first', { token: login('zz24b102') })
  expect(reply.status).toBe(200)
})

test.each([
  ['no login', undefined],
  ['a made-up login', 'nope'],
  ['a laptop login', 'dev.zz24b101'],
  ["a login signed with someone else's key", () => login('zz24b101', {}, forged)],
  ['an expired login', () => login('zz24b101', { exp: 1_700_000_000, iat: 1_699_990_000 })],
  ['a login for another app', () => login('zz24b101', { aud: 'other' })],
  ['an email nobody confirmed', () => login('zz24b101', { email_verified: false })],
])('%s is refused with our own error', async (_name, token) => {
  const reply = await ask('GET', '/api/me', { token: typeof token === 'function' ? token() : token })
  expect(reply).toMatchObject({ status: 401, body: { error: { code: 'signed_out' } } })
})

test('changing the email of an account to another roll number changes nothing', async () => {
  const { body: before } = await ask('GET', '/api/me', { token: login('zz24b103') })
  const { sub } = JSON.parse(Buffer.from(login('zz24b103').split('.')[1], 'base64url').toString())
  const { body: after } = await ask('GET', '/api/me', { token: login('zz24b104', { sub }) })
  expect(after.profile).toEqual(before.profile)
})

test('the assistant looks something up and answers with the key from the secret, and each piece leaves as it comes', async () => {
  const realFetch = globalThis.fetch
  const usedKeys: (string | null)[] = []
  const PAUSE = 150
  async function* slowly() {
    for (const event of eventsOf({ text: ['Mental maths', ' and a group task.'] })) {
      if (event.includes('group task')) await new Promise((resolve) => setTimeout(resolve, PAUSE))
      yield event
    }
  }
  const replies = [
    () => streamOf(eventsOf({ look: [['search_blue_book', { query: 'optiver' }]] })),
    () => streamOf(slowly()),
    () => Response.json({ type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API.' } }, { status: 400 }),
  ]
  globalThis.fetch = async (url, init) => {
    expect(String(url)).toBe('https://api.anthropic.com/v1/messages')
    usedKeys.push(new Headers(init?.headers).get('authorization'))
    return replies.shift()!()
  }
  const question = { token: login('zz24b107'), body: { question: 'what does optiver ask in the interview', history: [] } }
  const eventsIn = ({ body }: Reply) => body.trimEnd().split('\n').map((line) => JSON.parse(line))
  try {
    expect((await ask('GET', '/api/assistant', question)).body.on).toBe(true)
    const out = new Wire()
    const reply = await send('POST', '/api/assistant', question, out)
    expect(reply).toMatchObject({ statusCode: 200, headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' } })
    expect(eventsIn(reply)).toEqual([
      { type: 'doing', text: 'Thinking' },
      { type: 'doing', text: 'Reading the Optiver entries' },
      { type: 'text', text: 'Mental maths' },
      { type: 'text', text: ' and a group task.' },
      { type: 'done', questionsLeftToday: expect.any(Number) },
    ])
    const at = (words: string) => out.parts.find((part) => part.bytes.includes(words))!.at
    expect(at('group task') - at('Mental maths')).toBeGreaterThan(PAUSE / 2)

    const without = await send('POST', '/api/assistant', question)
    expect(without.statusCode).toBe(200)
    expect(eventsIn(without).at(-1)).toMatchObject({ type: 'failed', message: expect.stringContaining('used up its credits') })
    expect(usedKeys).toEqual(Array(3).fill('Bearer sk-ant-live'))
  } finally {
    globalThis.fetch = realFetch
  }
})

test('an answer to a case is checked in the released code', async () => {
  const realFetch = globalThis.fetch
  const parts = { split: 'weak', assumptions: 'good', sums: 'good', answer: 'good', check: 'missing' }
  const said = { attempt: 'real', sums: [{ quote: '7 x 8 = 65', sum: '7 * 8', says: '65', leadsTo: '' }], problems: [], works: [], parts, standing: 'It stops early.', next: 'Split first.' }
  globalThis.fetch = async () => Response.json(messageOf(JSON.stringify(said)))
  try {
    const body = { caseId: 'pc-chai-on-campus', answer: 'Cups: 7 x 8 = 65', solutionOpened: false }
    const reply = await ask('POST', '/api/feedback', { token: login('zz24b108'), body })
    expect(reply).toMatchObject({ status: 200, body: { feedback: { problems: [{ quote: '7 x 8 = 65', wrong: '7 × 8 comes to 56, not 65.' }] } } })
  } finally {
    globalThis.fetch = realFetch
  }
})

test('an unknown address under /api is our 404, in JSON', async () => {
  const reply = await ask('GET', '/api/nothing-here', { token: login('zz24b101') })
  expect(reply).toMatchObject({ status: 404, body: { error: { code: 'not_found' } } })
  expect(reply.headers['content-type']).toContain('application/json')
})

test('a busy student is slowed down alone, though everyone arrives from the same address', async () => {
  const busy = login('zz24b105')
  let last: number | undefined
  for (let i = 0; i < 241; i++) last = (await ask('GET', '/api/competitions', { token: busy })).status
  expect(last).toBe(429)
  expect((await ask('GET', '/api/competitions', { token: login('zz24b106') })).status).toBe(200)
})

const PAGE = { statusCode: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' } }
const built = (coding: string) => readdirSync(`dist-api/site/${coding}`)

test.each(['/', '/forum', '/forum/some-post', '/assets', '/apiary', '//assets/x.js', '//api/health', '/../lambda.mjs', '/%2e%2e/lambda.mjs', '/%00', '/%zz', '/\0'])(
  '%j opens our one page, set to our user pool',
  async (path) => {
    const reply = await send('GET', path)
    expect(reply).toMatchObject(PAGE)
    expect(reply.body).toContain('<div id="root"></div>')
    // The client id put in the page must not have touched the script that the rules allow by its hash.
    const script = /<script>([^]*?)<\/script>/.exec(String(reply.body))![1]
    expect(CONTENT_SECURITY_POLICY).toContain(`'sha256-${createHash('sha256').update(script).digest('base64')}'`)
    expect(reply.body).toContain(`<meta name="cognito-client-id" content="${CLIENT}" />`)
  },
)

test('every file the page can ask for arrives whole, with its type, and is kept for a year', async () => {
  const [page, scripts, fonts] = [(await send('GET', '/')).body, built('br'), built('identity')]
  const named = [...page.matchAll(/"\/assets\/([^"]+)"/g)].map((m) => m[1])
  expect(named.length).toBeGreaterThan(1)
  expect([...scripts, ...fonts]).toEqual(expect.arrayContaining(named))
  expect(built('gzip')).toEqual(scripts)
  const types: Record<string, string> = {
    js: 'text/javascript; charset=utf-8',
    mjs: 'text/javascript; charset=utf-8',
    css: 'text/css; charset=utf-8',
    woff2: 'font/woff2',
    wasm: 'application/wasm',
    zip: 'application/zip',
  }
  for (const name of [...scripts, ...fonts]) {
    const [br, gzip] = await Promise.all(['gzip, deflate, br, zstd', 'gzip'].map((accept) =>
      send('GET', `/assets/${name}`, { headers: { 'accept-encoding': accept } })))
    for (const reply of [br, gzip]) {
      expect(reply.statusCode).toBe(200)
      expect(reply.headers).toMatchObject({
        'content-type': types[name.split('.').at(-1)!],
        'cache-control': 'public, max-age=31536000, immutable',
      })
      // Lambda sends the first 6 MB at full speed. Only what runs code, asked for by a Run, may be over 1 MB.
      expect(reply.bytes.length).toBeLessThan(/^py|\.worker-/.test(name) ? 6_000_000 : 1_000_000)
    }
    const [one, two] = [br.bytes, gzip.bytes]
    if (fonts.includes(name)) {
      expect(br.headers).not.toHaveProperty('content-encoding')
      expect(one.equals(readFileSync(`dist-api/site/identity/${name}`))).toBe(true)
    } else {
      expect([br, gzip].map((r) => [r.headers['content-encoding'], r.headers.vary])).toEqual([['br', 'accept-encoding'], ['gzip', 'accept-encoding']])
      expect(brotliDecompressSync(one).equals(gunzipSync(two))).toBe(true)
    }
  }
})

test.each([['br', 'br'], ['BR;q=0.5, gzip', 'br'], ['gzip, br;q=0', 'gzip'], ['gzip, br; q=0.000', 'gzip'], ['brotli', 'gzip'], ['', 'gzip']])(
  'a browser that takes "%s" gets %s',
  async (accept, coding) => {
    const reply = await send('GET', `/assets/${built('br')[0]}`, { headers: { 'accept-encoding': accept } })
    expect(reply.headers['content-encoding']).toBe(coding)
  },
)

test.each([
  '/assets/', '/assets/nothing-here.js', '/assets/../index.html', '/assets/../../lambda.mjs', '/assets/..%2f..%2flambda.mjs', '/assets/%2e%2e/%2e%2e/lambda.mjs',
  '/assets//etc/passwd', '/assets/..\\..\\lambda.mjs', '/assets/%00', '/assets/\0', '/assets/br', '/assets/.', '/assets/..', '/assets/__proto__',
])('%j is a missing file, and nothing outside the folder', async (path) => {
  expect(await send('GET', path)).toMatchObject({ statusCode: 404, body: 'No such file.', headers: { 'cache-control': 'no-cache' } })
})

test('HEAD gives the same headers without the body, and the site takes no changes', async () => {
  for (const path of ['/forum', `/assets/${built('br')[0]}`]) {
    const [get, head] = [await send('GET', path), await send('HEAD', path)]
    expect(head).toMatchObject({ statusCode: 200, headers: get.headers, body: '' })
  }
  expect(await send('HEAD', '/api/health')).toMatchObject({ statusCode: 200, body: '' })
  expect(await send('POST', '/forum', { body: {} })).toMatchObject({ statusCode: 405, headers: { allow: 'GET, HEAD' } })
})

test('every answer has the security headers, each of them once', async () => {
  const asked: [string, string][] = [
    ['GET', '/'], ['GET', '/assets/nothing-here.js'], ['GET', `/assets/${built('br')[0]}`], ['POST', '/forum'],
    ['GET', '/api/health'], ['GET', '/api/me'], ['GET', '/api/nothing-here'], ['GET', '/api/%zz'],
  ]
  for (const [method, path] of asked) {
    const { headers } = await send(method, path)
    expect(headers, path).toMatchObject({
      'content-security-policy': CONTENT_SECURITY_POLICY,
      'strict-transport-security': 'max-age=31536000',
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
      'referrer-policy': 'strict-origin-when-cross-origin',
      'permissions-policy': 'camera=(), microphone=(), geolocation=()',
    })
    const names = Object.keys(headers).map((name) => name.toLowerCase())
    expect(new Set(names).size).toBe(names.length)
  }
})

test('the sign-in page can wake the database without a login, and gets no word on it', async () => {
  aurora.sleep(1)
  expect(await send('POST', '/api/wake')).toMatchObject({ statusCode: 204, body: '' })
  // The one refusal was spent on it, so it did reach the database.
  const from = performance.now()
  expect((await ask('GET', '/api/me', { token: login('zz24b101') })).status).toBe(200)
  expect(performance.now() - from).toBeLessThan(1000)
})

test('the site answers while the database sleeps, and writes nothing to the log', async () => {
  // Lines from the tests above are still on their way for a moment.
  await new Promise((resolve) => setTimeout(resolve, 100))
  const log = vi.spyOn(process.getBuiltinModule('node:fs'), 'write')
  aurora.sleep(100)
  try {
    expect(await send('GET', '/')).toMatchObject(PAGE)
    expect((await send('GET', `/assets/${built('br')[0]}`)).statusCode).toBe(200)
    await send('GET', '/api/health')
    const lines = () => log.mock.calls.map((call) => String(call[1])).join('').trim().split('\n')
    await vi.waitFor(() => expect(lines().at(-1)).toContain('/api/health'))
    expect(lines()).toHaveLength(1)
  } finally {
    aurora.sleep(0)
    log.mockRestore()
  }
})

/* The same function behind API Gateway, at the site's own address. */

/** Without what is new in every answer: the count of requests left, and its clock. */
const lasting = ({ headers, ...rest }: Reply) => ({
  ...rest,
  headers: Object.fromEntries(Object.entries(headers).filter(([name]) => !/^(date|x-ratelimit-.+)$/.test(name))),
})

test('both addresses answer the same, whatever is asked', async () => {
  const token = login('zz24b110')
  const [script, font] = [built('br')[0], built('identity')[0]]
  const br = { 'accept-encoding': 'gzip, deflate, br, zstd' }
  const asked: [string, string, Asked?][] = [
    ...['/', '/forum', '/forum?q=a&q=b', '/live', '/live/forum', '//assets/x.js', '/../lambda.mjs', '/%2e%2e/x', '/%zz', '/\u0000', '/caf\u00e9', '/a%20b/%F0%9F%99%82']
      .map((path): [string, string] => ['GET', path]),
    ['HEAD', '/forum'], ['POST', '/forum', { body: {} }], ['DELETE', '/'],
    ['GET', `/assets/${script}`, { headers: br }], ['GET', `/assets/${script}`, { headers: { 'accept-encoding': 'gzip' } }], ['GET', `/assets/${script}`],
    ['HEAD', `/assets/${script}`, { headers: br }], ['GET', `/assets/${font}`, { headers: br }],
    ['GET', '/assets/nothing-here.js'], ['GET', '/assets/..%2f..%2flambda.mjs'], ['GET', '/live/assets/x.js'],
    ['GET', '/api/health'], ['HEAD', '/api/health'], ['GET', '/api'], ['GET', '/api/%zz'], ['GET', '/live/api/health'], ['OPTIONS', '/api/health'],
    ['GET', '/api/me'], ['GET', '/api/me', { token }], ['GET', '/api/me', { headers: { authorization: `Bearer ${token}` } }],
    ['GET', '/api/me', { token: 'nope' }], ['GET', '/api/nothing-here', { token }],
    ['GET', '/api/forum/posts?q=optiver,+first%20%26%20last&sort=new', { token }], ['GET', '/api/forum/posts?limit=many', { token }],
    ['GET', '/api/forum/posts?sort=new&sort=top', { token }], ['GET', '/api/forum/posts/not-an-id', { token }],
    ['POST', '/api/forum/posts', { token, body: { title: '' } }], ['POST', '/api/forum/posts', { token }],
    ['PATCH', '/api/me/profile', { token, body: { name: 'R\u00e9sum\u00e9 \ud83d\ude42' } }],
    ['POST', '/api/forum/posts', { token, body: { title: 'x'.repeat(300_000) } }],
  ]
  for (const [method, path, more] of asked) {
    const [old, own] = [await send(method, path, more), await sendToSite(method, path, more)]
    expect(lasting(own), `${method} ${path}`).toEqual(lasting(old))
  }
})

test('a header sent twice is one value with a comma, and a login sent twice is no login', async () => {
  const token = login('zz24b110')
  const headers = { 'x-login': [`Bearer ${token}`], 'X-Login': [`Bearer ${token}`] }
  const out = new Wire()
  const event = {
    httpMethod: 'GET', path: '/api/me', multiValueHeaders: headers, multiValueQueryStringParameters: null, body: null, isBase64Encoded: false,
    requestContext: { requestId: randomUUID(), identity: { sourceIp: '203.0.113.7' } },
  }
  await handler(event as unknown as APIGatewayProxyEvent, out, { awsRequestId: randomUUID() } as Context)
  expect(readReply(out).statusCode).toBe(401)
  const [script] = built('br')
  const accepts = { ...event, path: `/assets/${script}`, multiValueHeaders: { 'Accept-Encoding': ['gzip', 'br'] } }
  const file = new Wire()
  await handler(accepts as unknown as APIGatewayProxyEvent, file, { awsRequestId: randomUUID() } as Context)
  expect(readReply(file).headers['content-encoding']).toBe('br')
})

test('through API Gateway a change is saved and found again, and a reply from Claude still leaves in pieces', async () => {
  const token = login('zz24b111')
  const title = 'Is 75% enough, or C++ too? \ud83d\ude42'
  const body = { title, body: 'For Optiver.', topic: 'general', flair: 'Question', isAnonymous: false }
  expect((await sendToSite('POST', '/api/forum/posts', { token, body })).statusCode).toBe(200)
  const found = await sendToSite('GET', `/api/forum/posts?q=${encodeURIComponent('75% enough, C++')}`, { token })
  expect(JSON.parse(found.body)).toMatchObject([{ title }])

  const realFetch = globalThis.fetch
  async function* slowly() {
    for (const event of eventsOf({ text: ['First half', ' and second half.'] })) {
      if (event.includes('second half')) await new Promise((resolve) => setTimeout(resolve, 150))
      yield event
    }
  }
  globalThis.fetch = async () => streamOf(slowly())
  try {
    const out = new Wire()
    const reply = await sendToSite('POST', '/api/assistant', { token, body: { question: 'how do I prepare for a group task', history: [] } }, out)
    expect(reply.headers['content-type']).toBe('application/x-ndjson; charset=utf-8')
    const at = (words: string) => out.parts.find((part) => part.bytes.includes(words))!.at
    expect(at('second half') - at('First half')).toBeGreaterThan(75)
  } finally {
    globalThis.fetch = realFetch
  }
})

test('one limit counts a student at both addresses', async () => {
  const token = login('zz24b112')
  let last: number | undefined
  for (let i = 0; i < 241; i++) last = (await (i % 2 ? send : sendToSite)('GET', '/api/competitions', { token })).statusCode
  expect(last).toBe(429)
})

/* Once the site has moved. */

let moved: Handler
beforeAll(async () => {
  process.env.MOVED_TO = SITE
  const again = '../../dist-api/lambda.mjs?moved'
  ;({ handler: moved } = await import(again))
  delete process.env.MOVED_TO
})

test.each([
  ['/', '/'],
  ['/forum/some-post?q=a%20b&range=all', '/forum/some-post?q=a%20b&range=all'],
  ['/caf\u00e9', '/caf%C3%A9'],
  ['/a%2Fb%zz', '/a%2Fb%zz'],
  ['//evil.example/x', '//evil.example/x'],
  ['/\\evil.example', '//evil.example'],
  ['/\t/evil.example', '//evil.example'],
  ['.evil.example', '/.evil.example'],
  ['@evil.example', '/@evil.example'],
  [':8443/x', '/:8443/x'],
  ['https://evil.example/', '/https://evil.example/'],
  ['/x\r\nset-cookie: a=b', '/xset-cookie:%20a=b'],
  ['/x#y', '/x%23y'],
])('%j at the old address leads to the same page at ours, and never to another site', async (path, there) => {
  for (const method of ['GET', 'HEAD']) {
    const reply = await send(method, path, { to: moved })
    expect(reply).toMatchObject({ statusCode: 302, body: '', headers: { location: `https://${SITE}${there}`, 'cache-control': 'no-store' } })
    expect(new URL(reply.headers.location).host).toBe(SITE)
    expect(reply.headers).toHaveProperty('strict-transport-security')
  }
})

test('after the move, open tabs at the old address keep their files, their requests and their own checks', async () => {
  const to = moved
  expect(await send('GET', `/assets/${built('br')[0]}`, { to })).toMatchObject({ statusCode: 200 })
  expect(await send('GET', '/assets/nothing-here.js', { to })).toMatchObject({ statusCode: 404 })
  expect(await send('GET', '/api/me', { to, token: login('zz24b110') })).toMatchObject({ statusCode: 200 })
  expect(await send('POST', '/forum', { to, body: {} })).toMatchObject({ statusCode: 405 })
  expect(await send('GET', '/forum', { to, headers: { 'sec-fetch-mode': 'cors' } })).toMatchObject(PAGE)
  expect(await send('GET', '/forum', { to, headers: { 'sec-fetch-mode': 'navigate' } })).toMatchObject({ statusCode: 302 })
  // At its own address the site never sends anyone on, which would go round for ever.
  for (const path of ['/', '/forum', '//evil.example']) expect(await sendToSite('GET', path, { to })).toMatchObject(PAGE)
})

test('before the move the old address shows its pages itself', async () => {
  expect(await send('GET', '/forum')).toMatchObject(PAGE)
})
