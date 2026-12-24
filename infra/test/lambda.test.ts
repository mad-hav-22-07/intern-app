import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2, Context } from 'aws-lambda'
import { createHash, createSign, generateKeyPairSync, randomUUID } from 'node:crypto'
import http, { createServer } from 'node:http'
import https from 'node:https'
import { syncBuiltinESMExports } from 'node:module'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { openTestAurora } from '../../api/test/aurora'
import { migrateAurora } from '../../api/src/db/client'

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
let aurora: Awaited<ReturnType<typeof openTestAurora>>
const realRequest = https.request

beforeAll(async () => {
  aurora = await openTestAurora()
  await migrateAurora(aurora.db)
  await new Promise<void>((resolve) => keys.listen(0, '127.0.0.1', resolve))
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

/** One request as Lambda gets it from CloudFront: `authorization` holds CloudFront's signature. */
async function ask(method: string, path: string, { token, body }: { token?: string; body?: object } = {}) {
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
      authorization: 'AWS4-HMAC-SHA256 Credential=AKIA/20261231/ap-south-1/lambda/aws4_request, SignedHeaders=host, Signature=0',
      'x-amz-content-sha256': createHash('sha256').update(text ?? '').digest('hex'),
      'x-forwarded-for': '203.0.113.7',
      'x-forwarded-proto': 'https',
      via: '2.0 abc.cloudfront.net (CloudFront)',
      ...(token && { 'x-login': `Bearer ${token}` }),
      ...(text && { 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(text)) }),
    },
    requestContext: {
      accountId: 'anonymous',
      apiId: 'abc',
      domainName: 'abc.lambda-url.ap-south-1.on.aws',
      domainPrefix: 'abc',
      http: { method, path: rawPath, protocol: 'HTTP/1.1', sourceIp: '64.252.0.1', userAgent: 'Amazon CloudFront' },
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
  const reply = await handler(event, { awsRequestId: randomUUID() } as Context)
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

test('an unknown address under /api is our 404, in JSON', async () => {
  const reply = await ask('GET', '/api/nothing-here', { token: login('zz24b101') })
  expect(reply).toMatchObject({ status: 404, body: { error: { code: 'not_found' } } })
  expect(reply.headers['content-type']).toContain('application/json')
})

test('a busy student is slowed down alone, though everyone arrives from the same CloudFront address', async () => {
  const busy = login('zz24b105')
  let last: number | undefined
  for (let i = 0; i < 241; i++) last = (await ask('GET', '/api/competitions', { token: busy })).status
  expect(last).toBe(429)
  expect((await ask('GET', '/api/competitions', { token: login('zz24b106') })).status).toBe(200)
})
