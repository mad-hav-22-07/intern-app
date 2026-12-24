import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2, Context } from 'aws-lambda'
import { createHash, createSign, generateKeyPairSync, randomUUID } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import http, { createServer } from 'node:http'
import https from 'node:https'
import { syncBuiltinESMExports } from 'node:module'
import type { AddressInfo } from 'node:net'
import { brotliDecompressSync, gunzipSync } from 'node:zlib'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { openTestAurora } from '../../api/test/aurora'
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

type Handler = (event: APIGatewayProxyEventV2, context: Context) => Promise<APIGatewayProxyStructuredResultV2>
let handler: Handler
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

type Asked = { token?: string; body?: object; headers?: Record<string, string> }

/** One request as Lambda gets it from the function's address. */
async function send(method: string, path: string, { token, body, headers }: Asked = {}) {
  const [rawPath, rawQueryString = ''] = path.split('?')
  const text = body && JSON.stringify(body)
  const event: APIGatewayProxyEventV2 = {
    version: '2.0',
    routeKey: '$default',
    rawPath,
    rawQueryString,
    ...(rawQueryString && { queryStringParameters: Object.fromEntries(new URLSearchParams(rawQueryString)) }),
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
  return handler(event, { awsRequestId: randomUUID() } as Context)
}

async function ask(method: string, path: string, asked?: Asked) {
  const reply = await send(method, path, asked)
  return { status: reply.statusCode, headers: reply.headers!, body: reply.body ? JSON.parse(reply.body) : null }
}

test('the handler takes no callback, which Node.js 24 on Lambda refuses', () => {
  expect(handler.length).toBeLessThan(3)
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

test('a Blue Book question goes to Claude with the key from the secret, and still finds entries without credits', async () => {
  const realFetch = globalThis.fetch
  const usedKeys: (string | null)[] = []
  let credits = true
  globalThis.fetch = async (url, init) => {
    expect(String(url)).toBe('https://api.anthropic.com/v1/messages')
    usedKeys.push(new Headers(init?.headers).get('authorization'))
    if (!credits) {
      const error = { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API.' }
      return Response.json({ type: 'error', error }, { status: 400 })
    }
    const text = JSON.stringify({ answered: true, answer: 'Mental maths.', sourceIds: ['bb-2526-optiver-swe'] })
    return Response.json({ stop_reason: 'end_turn', content: [{ type: 'text', text }], usage: { input_tokens: 1, output_tokens: 1 } })
  }
  try {
    const question = { token: login('zz24b107'), body: { question: 'what does optiver ask in the interview' } }
    expect((await ask('POST', '/api/bluebook/ask', question)).body).toMatchObject({ mode: 'ai', answer: 'Mental maths.' })
    credits = false
    const without = await ask('POST', '/api/bluebook/ask', question)
    expect(without).toMatchObject({ status: 200, body: { mode: 'search', answer: null } })
    expect(without.body.sources[0].name).toMatch(/^Optiver/)
    expect(usedKeys).toEqual(['Bearer sk-ant-live', 'Bearer sk-ant-live'])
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
    expect(reply.body).toContain(`<meta name="cognito-client-id" content="${CLIENT}" />`)
  },
)

test('every file the page can ask for arrives whole, with its type, and is kept for a year', async () => {
  const [page, scripts, fonts] = [(await send('GET', '/')).body!, built('br'), built('identity')]
  const named = [...page.matchAll(/"\/assets\/([^"]+)"/g)].map((m) => m[1])
  expect(named.length).toBeGreaterThan(1)
  expect(scripts).toEqual(expect.arrayContaining(named))
  expect(built('gzip')).toEqual(scripts)
  const types: Record<string, string> = { js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', woff2: 'font/woff2' }
  for (const name of [...scripts, ...fonts]) {
    const [br, gzip] = await Promise.all(['gzip, deflate, br, zstd', 'gzip'].map((accept) =>
      send('GET', `/assets/${name}`, { headers: { 'accept-encoding': accept } })))
    for (const reply of [br, gzip]) {
      expect(reply).toMatchObject({ statusCode: 200, isBase64Encoded: true })
      expect(reply.headers).toMatchObject({
        'content-type': types[name.split('.').at(-1)!],
        'cache-control': 'public, max-age=31536000, immutable',
      })
      // Lambda stops at 6 MB.
      expect(reply.body!.length).toBeLessThan(1_000_000)
    }
    const [one, two] = [br, gzip].map((reply) => Buffer.from(reply.body!, 'base64'))
    if (fonts.includes(name)) {
      expect(br.headers).not.toHaveProperty('content-encoding')
      expect(one.equals(readFileSync(`dist-api/site/identity/${name}`))).toBe(true)
    } else {
      expect([br, gzip].map((r) => [r.headers!['content-encoding'], r.headers!.vary])).toEqual([['br', 'accept-encoding'], ['gzip', 'accept-encoding']])
      expect(brotliDecompressSync(one).equals(gunzipSync(two))).toBe(true)
    }
  }
})

test.each([['br', 'br'], ['BR;q=0.5, gzip', 'br'], ['gzip, br;q=0', 'gzip'], ['gzip, br; q=0.000', 'gzip'], ['brotli', 'gzip'], ['', 'gzip']])(
  'a browser that takes "%s" gets %s',
  async (accept, coding) => {
    const reply = await send('GET', `/assets/${built('br')[0]}`, { headers: { 'accept-encoding': accept } })
    expect(reply.headers!['content-encoding']).toBe(coding)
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
    const names = Object.keys(headers!).map((name) => name.toLowerCase())
    expect(new Set(names).size).toBe(names.length)
  }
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
