import { App } from 'aws-cdk-lib'
import { Template } from 'aws-cdk-lib/assertions'
import type { PreSignUpTriggerEvent } from 'aws-lambda'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inspect } from 'node:util'
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { DataStack } from '../data-stack'
import { REGION, SIGN_UPS_PER_DAY } from '../settings'

/* The packed file that goes to Lambda, loaded the way Lambda loads it. */

type Values = Record<string, { N: string }>
type Item = { freeAt?: number; places?: number }

/** Stands in for the DynamoDB table: it checks and writes in one step, and knows the two writes we send. */
const items = new Map<string, Item>()
const writes: Record<string, (body: any, values: Values) => boolean> = {
  PutItem({ Item: item, ConditionExpression }, values) {
    expect(ConditionExpression).toBe('attribute_not_exists(slot) OR freeAt <= :now')
    const used = items.get(item.slot.S)
    if (used && used.freeAt! > Number(values[':now'].N)) return false
    items.set(item.slot.S, { freeAt: Number(item.freeAt.N) })
    return true
  },
  UpdateItem({ Key, UpdateExpression, ConditionExpression }, values) {
    expect(UpdateExpression).toBe('ADD places :one SET freeAt = :later')
    expect(ConditionExpression).toBe('attribute_not_exists(places) OR places < :most')
    const { places = 0 } = items.get(Key.slot.S) ?? {}
    if (places >= Number(values[':most'].N)) return false
    items.set(Key.slot.S, { places: places + Number(values[':one'].N), freeAt: Number(values[':later'].N) })
    return true
  },
}
let trouble: 'none' | 'never answers' | 'errors' | 'saves, then errors' = 'none'
const table = createServer(async (request, response) => {
  if (trouble === 'never answers') return
  if (trouble === 'errors') return void response.writeHead(500).end()
  const body = JSON.parse(Buffer.concat(await request.toArray()).toString())
  const done = writes[String(request.headers['x-amz-target']).split('.').pop()!](body, body.ExpressionAttributeValues)
  if (trouble === 'saves, then errors' && Math.random() < 0.3) return void response.writeHead(500).end()
  const refusal = { __type: 'com.amazonaws.dynamodb.v20120810#ConditionalCheckFailedException', message: 'no' }
  response.writeHead(done ? 200 : 400, { 'content-type': 'application/x-amz-json-1.0' }).end(JSON.stringify(done ? {} : refusal))
})

const folder = mkdtempSync(join(tmpdir(), 'internapp-sign-up-'))
let handler: typeof import('../pre-sign-up').handler
beforeAll(async () => {
  await new Promise<void>((resolve) => table.listen(0, '127.0.0.1', resolve))
  const app = new App({ outdir: folder })
  const data = new DataStack(app, 'internapp-data', { env: { region: REGION }, copies: null })
  const [packed] = Object.values(Template.fromStack(data).findResources('AWS::Lambda::Function'))
  expect(packed.Properties.Handler).toBe('index.handler')
  Object.assign(process.env, {
    // As on Lambda, where the day would otherwise change at 5:30 am in India.
    TZ: 'UTC',
    ...packed.Properties.Environment.Variables,
    AWS_ENDPOINT_URL_DYNAMODB: `http://127.0.0.1:${(table.address() as AddressInfo).port}`,
    AWS_REGION: REGION,
    AWS_ACCESS_KEY_ID: 'test',
    AWS_SECRET_ACCESS_KEY: 'test',
    TABLE: 'sign-ups',
  })
  const file = join(folder, `asset.${packed.Properties.Code.S3Key.replace('.zip', '')}`, 'index.js')
  ;({ handler } = createRequire(import.meta.url)(file))
})
beforeEach(() => {
  items.clear()
  trouble = 'none'
  vi.useRealTimers()
})
afterAll(() => {
  table.closeAllConnections()
  table.close()
  rmSync(folder, { recursive: true, force: true })
})

const signUp = (userAttributes: Record<string, string>, triggerSource = 'PreSignUp_SignUp') =>
  handler({
    triggerSource,
    request: { userAttributes },
    response: { autoConfirmUser: false, autoVerifyEmail: false, autoVerifyPhone: false },
  } as PreSignUpTriggerEvent)

const EMAIL = 'zz24b101@smail.iitm.ac.in'

test('a roll-number address may sign up, and still has to enter the code', async () => {
  const { response } = await signUp({ email: EMAIL })
  expect(response).toEqual({ autoConfirmUser: false, autoVerifyEmail: false, autoVerifyPhone: false })
})

test.each([
  'zz24b101+1@smail.iitm.ac.in',
  'zz24b.101@smail.iitm.ac.in',
  'ZZ24B101@smail.iitm.ac.in',
  'office@smail.iitm.ac.in',
  'zz24b101@gmail.com',
  'zz24b101@smail.iitm.ac.in.example.com',
  'zz24b101@smailxiitm.ac.in',
  `${EMAIL}\n`,
  '',
])('%j is refused before anything is counted', async (email) => {
  await expect(signUp({ email })).rejects.toThrow('limited to')
  expect(items.size).toBe(0)
})

test('a sign-up without an email is refused', async () => {
  await expect(signUp({})).rejects.toThrow('limited to')
})

test('twenty sign-ups at the same moment let five through', async () => {
  const results = await Promise.allSettled(Array.from({ length: 20 }, () => signUp({ email: EMAIL })))
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(5)
  for (const r of results) if (r.status === 'rejected') expect(r.reason.message).toBe('Too many codes for this address.')
  // One student's limit is not another's.
  await signUp({ email: 'zz24b102@smail.iitm.ac.in' })
})

test('any hour holds at most five, also across the turn of the clock', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2026, 11, 31, 10, 50) })
  for (let i = 0; i < 5; i++) await signUp({ email: EMAIL })
  vi.setSystemTime(Date.UTC(2026, 11, 31, 11, 49, 59))
  await expect(signUp({ email: EMAIL })).rejects.toThrow('Too many')
  vi.setSystemTime(Date.UTC(2026, 11, 31, 11, 50))
  await signUp({ email: EMAIL })
})

const roll = (n: number) => `zz24b${String(n).padStart(3, '0')}@smail.iitm.ac.in`

const placesUsed = () => [...items].filter(([slot]) => slot.startsWith('day#')).map(([, { places }]) => places)
const accepted = async (emails: string[]) =>
  (await Promise.allSettled(emails.map((email) => signUp({ email })))).filter((r) => r.status === 'fulfilled').length

test('a hundred different addresses at the same moment open only as many accounts as a day allows', async () => {
  const results = await Promise.allSettled(Array.from({ length: 100 }, (_, n) => signUp({ email: roll(n) })))
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(SIGN_UPS_PER_DAY)
  for (const r of results) if (r.status === 'rejected') expect(r.reason.message).toContain('Try again tomorrow')
  expect(placesUsed()).toEqual([SIGN_UPS_PER_DAY])
})

test('the total also holds when ten addresses are each tried twenty times at once', async () => {
  expect(await accepted(Array.from({ length: 200 }, (_, n) => roll(n % 10)))).toBe(SIGN_UPS_PER_DAY)
  expect(placesUsed()).toEqual([SIGN_UPS_PER_DAY])
})

test("refused addresses use up none of the day's places", async () => {
  expect(await accepted(Array.from({ length: 50 }, () => EMAIL))).toBe(5)
  expect(await accepted(Array.from({ length: 50 }, (_, n) => `made.up.${n}@gmail.com`))).toBe(0)
  expect(placesUsed()).toEqual([5])
})

test("the day's places come back at midnight in India, and each day has its own total", async () => {
  const crowd = (from: number) => Array.from({ length: 60 }, (_, n) => roll(from + n))
  vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2026, 11, 28, 18, 29, 59) })
  expect(await accepted(crowd(0))).toBe(SIGN_UPS_PER_DAY)
  vi.setSystemTime(Date.UTC(2026, 11, 28, 18, 30))
  expect(await accepted(crowd(100))).toBe(SIGN_UPS_PER_DAY)
  // 5:30 am in India, when the date changes in UTC.
  vi.setSystemTime(Date.UTC(2026, 11, 29, 0, 0))
  expect(await accepted(crowd(200))).toBe(0)
  expect(placesUsed()).toEqual([SIGN_UPS_PER_DAY, SIGN_UPS_PER_DAY])
})

test('an administrator can make an account for a roll number, even on a full day, without using a place', async () => {
  await accepted(Array.from({ length: SIGN_UPS_PER_DAY }, (_, n) => roll(n)))
  const before = structuredClone([...items])
  for (let n = 0; n < 10; n++) await signUp({ email: EMAIL }, 'PreSignUp_AdminCreateUser')
  await expect(signUp({ email: 'zz24b101@gmail.com' }, 'PreSignUp_AdminCreateUser')).rejects.toThrow('limited to')
  expect([...items]).toEqual(before)
})

test.each(['never answers', 'errors'] as const)('a table that %s lets nobody in, and says so in time', async (kind) => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  trouble = kind
  const start = performance.now()
  await expect(signUp({ email: EMAIL })).rejects.toThrow(/^Sign-up is not working right now\. Try again in a few minutes\.$/)
  // Cognito gives up after 5 seconds, and a new copy needs some of them to start.
  expect(performance.now() - start).toBeLessThan(3500)
  expect(log).toHaveBeenCalledOnce()
  expect(inspect(log.mock.calls, { depth: 9, showHidden: true })).not.toContain('zz24b101')
  log.mockRestore()
})

test('replies lost on the way can waste places but never add any', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  trouble = 'saves, then errors'
  expect(await accepted(Array.from({ length: 100 }, (_, n) => roll(n)))).toBeLessThanOrEqual(SIGN_UPS_PER_DAY)
  expect(placesUsed()).toEqual([SIGN_UPS_PER_DAY])
  log.mockRestore()
})
