import { execFile } from 'node:child_process'
import { generateKeyPairSync, sign } from 'node:crypto'
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { CognitoJwtVerifier } from 'aws-jwt-verify'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { cognitoAccounts, newPassword } from './accounts'
import { changedLogins, isOurError } from './browser'

/* `aws` is a stand-in that writes down what it was asked, and what it could read from its input. */
const STAND_IN = `#!${process.execPath}
const { appendFileSync, readFileSync } = require('node:fs')
const args = process.argv.slice(2)
const input = args.includes('file:///dev/stdin') ? readFileSync(0, 'utf8') : ''
appendFileSync(process.env.DONE, JSON.stringify({ args, input, profile: process.env.AWS_PROFILE, key: process.env.AWS_ACCESS_KEY_ID }) + '\\n')
const say = (value) => console.log(JSON.stringify(value))
if (args.includes('nobody')) { console.error('An error occurred (UserNotFoundException)'); process.exit(254) }
if (args[0] === 'configure') process.exit(1)
if (args[0] === 'sts') say({ Account: '000000000000', Arn: process.env.ARN })
if (args[1] === 'describe-stacks') say({ Stacks: [{ Outputs: [{ OutputKey: 'SiteUrl', OutputValue: 'https://ours.example' }] }] })
if (args[1] === 'admin-create-user') say({ User: { Attributes: [{ Name: 'sub', Value: 'id-1' }] } })
if (args[1] === 'admin-get-user') say({ UserAttributes: [{ Name: 'sub', Value: 'id-1' }] })
`

let folder: string
const saved = { PATH: process.env.PATH, DONE: process.env.DONE }
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'internapp-live-'))
  writeFileSync(join(folder, 'aws'), STAND_IN)
  writeFileSync(join(folder, 'package.json'), '{"type":"commonjs"}')
  chmodSync(join(folder, 'aws'), 0o755)
  process.env.PATH = `${folder}${delimiter}${saved.PATH}`
  process.env.DONE = join(folder, 'done.txt')
})
afterEach(() => {
  process.env.PATH = saved.PATH
  if (saved.DONE === undefined) delete process.env.DONE
  else process.env.DONE = saved.DONE
  rmSync(folder, { recursive: true, force: true })
})

type Call = { args: string[]; input: string; profile?: string; key?: string }
const calls = (): Call[] =>
  existsSync(process.env.DONE!) ? readFileSync(process.env.DONE!, 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : []

function start(target: string[], arn: string): Promise<string> {
  const env = { ...process.env, ARN: arn, AWS_REGION: '', AWS_DEFAULT_REGION: '', AWS_ACCESS_KEY_ID: 'someone-else' }
  return new Promise((resolve) => {
    execFile(process.execPath, ['--import', 'tsx', 'scripts/live/run.ts', ...target], { env }, (_error, out, said) => resolve(out + said))
  })
}
const USER = 'arn:aws:iam::000000000000:user/internapp-admin'

test('refuses root, using our profile and no keys from the environment', async () => {
  expect(await start(['https://ours.example'], 'arn:aws:iam::000000000000:root')).toContain('signed in as root')
  expect(calls().every((c) => c.profile === 'internapp' && !c.key)).toBe(true)
  expect(calls().some((c) => c.args[0] === 'cognito-idp')).toBe(false)
}, 30_000)

test('makes nothing for an address that is not our live site, or for none', async () => {
  expect(await start(['https://other.example'], USER)).toContain('Our live site is https://ours.example')
  expect(await start([], USER)).toContain('Give the address of the live site')
  expect(await start(['http://ours.example'], USER)).toContain('Give the address of the live site')
  expect(calls().some((c) => c.args[0] === 'cognito-idp')).toBe(false)
}, 30_000)

test('makes an account without an email, and never puts the password where other programs can see it', async () => {
  const password = newPassword()
  const accounts = cognitoAccounts('pool')
  expect(await accounts.create('tester-1', { email: 'zz24b101@smail.iitm.ac.in', name: 'Asha Tester' }, password)).toBe('id-1')
  const [create, set] = calls()
  expect(create.args.join(' ')).toContain('--message-action SUPPRESS')
  expect(create.args.join(' ')).toContain('{"Name":"email_verified","Value":"true"}')
  expect(set.args).toContain('--permanent')
  expect(set.input).toBe(password)
  expect(JSON.stringify([create.args, set.args])).not.toContain(password)
})

test('an account that is already gone is fine to remove again', async () => {
  const accounts = cognitoAccounts('pool')
  expect(await accounts.idOf('nobody')).toBeNull()
  await accounts.remove('nobody')
  expect(await accounts.idOf('tester-1')).toBe('id-1')
})

test('each changed login is one that Cognito’s own check refuses, and the unchanged one passes', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const pack = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  const issuer = 'https://cognito-idp.ap-south-1.amazonaws.com/ap-south-1_test'
  const body = `${pack({ alg: 'RS256', kid: 'k' })}.${pack({ sub: 'a', iss: issuer, aud: 'client', token_use: 'id', iat: now, exp: now + 3600 })}`
  const login = `${body}.${sign('RSA-SHA256', Buffer.from(body), privateKey).toString('base64url')}`
  const verifier = CognitoJwtVerifier.create({ userPoolId: 'ap-south-1_test', clientId: 'client', tokenUse: 'id' })
  verifier.cacheJwks({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k', alg: 'RS256', use: 'sig' } as never] })

  expect((await verifier.verify(login)).sub).toBe('a')
  const changed = Object.values(changedLogins(login, 'b'))
  expect(changed).toHaveLength(4)
  for (const one of changed) await expect(verifier.verify(one)).rejects.toThrow()
})

test.each([
  ["Loading 'https://x.example/a' violates the following Content Security Policy directive", 'https://x.example/a', true],
  ['Failed to load resource: the server responded with a status of 500 ()', 'https://ours.example/api/me', true],
  ['Failed to load resource: the server responded with a status of 404 ()', 'https://ours.example/api/friends/1', false],
  ['Failed to load resource: the server responded with a status of 404 ()', 'https://ours.example/assets/a.js', true],
  ['Failed to load resource: the server responded with a status of 400 ()', 'https://cognito-idp.ap-south-1.amazonaws.com/', false],
  ['Failed to load resource: net::ERR_FAILED', 'https://cognito-idp.ap-south-1.amazonaws.com/', true],
  ['Failed to load resource: the server responded with a status of 404 ()', 'https://t0.gstatic.com/faviconV2', false],
  ["Access to fetch at 'https://codeforces.com/api' from origin 'https://ours.example' has been blocked by CORS policy", 'https://ours.example/', false],
  ['Something broke', '', true],
])('%s %s counts as ours: %s', (text, from, expected) => {
  expect(isOurError('https://ours.example', text, from)).toBe(expected)
})
