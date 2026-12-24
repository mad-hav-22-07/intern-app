import type { PreSignUpTriggerEvent } from 'aws-lambda'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest'

/** Stands in for the DynamoDB table: it checks and writes in one step, and knows the one condition we send. */
const freeAt = new Map<string, number>()
const table = createServer(async (request, response) => {
  const put = JSON.parse(Buffer.concat(await request.toArray()).toString())
  expect(request.headers['x-amz-target']).toMatch(/PutItem$/)
  expect(put.ConditionExpression).toBe('attribute_not_exists(slot) OR freeAt <= :now')
  const slot = put.Item.slot.S
  const used = freeAt.get(slot)
  if (used !== undefined && used > Number(put.ExpressionAttributeValues[':now'].N)) {
    const refusal = { __type: 'com.amazonaws.dynamodb.v20120810#ConditionalCheckFailedException', message: 'no' }
    return response.writeHead(400, { 'content-type': 'application/x-amz-json-1.0' }).end(JSON.stringify(refusal))
  }
  freeAt.set(slot, Number(put.Item.freeAt.N))
  response.writeHead(200, { 'content-type': 'application/x-amz-json-1.0' }).end('{}')
})

let handler: typeof import('../pre-sign-up').handler
beforeAll(async () => {
  await new Promise<void>((resolve) => table.listen(0, '127.0.0.1', resolve))
  Object.assign(process.env, {
    AWS_ENDPOINT_URL_DYNAMODB: `http://127.0.0.1:${(table.address() as AddressInfo).port}`,
    AWS_REGION: 'ap-south-1',
    AWS_ACCESS_KEY_ID: 'test',
    AWS_SECRET_ACCESS_KEY: 'test',
    TABLE: 'sign-ups',
  })
  ;({ handler } = await import('../pre-sign-up'))
})
beforeEach(() => {
  freeAt.clear()
  vi.useRealTimers()
})
afterAll(() => {
  table.closeAllConnections()
  table.close()
})

const signUp = (userAttributes: Record<string, string>) =>
  handler({
    triggerSource: 'PreSignUp_SignUp',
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
  expect(freeAt.size).toBe(0)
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
