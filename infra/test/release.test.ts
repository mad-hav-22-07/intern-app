import { spawn } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'

/* The real commands, with `aws`, `npm` and `npx` replaced by a stand-in that only writes down what it was asked. */

type World = {
  arn?: string
  region?: string
  freeCopies?: number
  stacks?: string[]
  /** The first command that contains this text fails. */
  failAt?: string
}

const STAND_IN = `#!${process.execPath}
const { appendFileSync, existsSync, readFileSync, writeFileSync } = require('node:fs')
const world = JSON.parse(readFileSync(process.env.WORLD, 'utf8'))
const line = [require('node:path').basename(process.argv[1]), ...process.argv.slice(2)].join(' ')
const say = (value) => console.log(JSON.stringify(value))
if (world.failAt && line.includes(world.failAt)) { console.error('it broke'); process.exit(1) }
if (line.startsWith('aws configure get region')) {
  if (!world.region) process.exit(1)
  console.log(world.region)
} else if (line.startsWith('aws sts')) say({ Account: '000000000000', Arn: world.arn })
else if (line.startsWith('aws lambda get-account-settings')) say({ AccountLimit: { UnreservedConcurrentExecutions: world.freeCopies } })
else if (line.startsWith('aws cloudformation describe-stacks')) {
  const name = process.argv[process.argv.indexOf('--stack-name') + 1]
  if (!world.stacks.includes(name)) { console.error('Stack with id ' + name + ' does not exist'); process.exit(254) }
  say({ Stacks: [{ StackStatus: 'CREATE_COMPLETE', Outputs: Object.entries(world.outputs).map(([OutputKey, OutputValue]) => ({ OutputKey, OutputValue })) }] })
} else {
  const settings = ['DB_NAME', 'VITE_COGNITO_CLIENT_ID'].filter((n) => process.env[n]).map((n) => n + '=' + process.env[n])
  appendFileSync(process.env.DONE, [...settings, line].join(' ') + '\\n')
  const deployed = /cdk --app=cdk.out deploy (\\S+)/.exec(line)?.[1]
  if (deployed) writeFileSync(process.env.WORLD, JSON.stringify({ ...world, stacks: [...world.stacks, deployed] }))
}
`

let folder: string
let site: ReturnType<typeof createServer>
let direct = 403
beforeEach(async () => {
  direct = 403
  folder = mkdtempSync(join(tmpdir(), 'internapp-release-'))
  for (const name of ['aws', 'npm', 'npx']) {
    writeFileSync(join(folder, name), STAND_IN)
    chmodSync(join(folder, name), 0o755)
  }
  writeFileSync(join(folder, 'package.json'), '{"type":"commonjs"}')
  site = createServer((request, response) => {
    if (request.url === '/direct/api/health') return response.writeHead(direct).end('{"Message":"Forbidden"}')
    if (request.url === '/api/health') return response.end('{"ok":true}')
    if (request.method === 'POST') return response.writeHead(401).end('{"error":{"code":"signed_out"}}')
    response.writeHead(200, { 'content-security-policy': "default-src 'none'" }).end('<div id="root"></div>')
  })
  await new Promise<void>((resolve) => site.listen(0, '127.0.0.1', resolve))
})
afterEach(() => {
  site.closeAllConnections()
  site.close()
  rmSync(folder, { recursive: true, force: true })
})

async function start(script: string, changes: World = {}, typed = 'yes\n', env: Record<string, string> = {}) {
  const url = `http://127.0.0.1:${(site.address() as AddressInfo).port}`
  const world = {
    arn: 'arn:aws:iam::000000000000:user/internapp-admin',
    freeCopies: 1000,
    stacks: ['internapp-toolkit'],
    outputs: {
      DatabaseName: 'internapp',
      ClusterArn: 'cluster',
      SecretArn: 'secret',
      ClientId: 'client1',
      SiteUrl: url,
      FilesBucket: 'files',
      ApiUrl: `${url}/direct/`,
    },
    ...changes,
  }
  const files = { WORLD: join(folder, 'world.json'), DONE: join(folder, 'done.txt') }
  writeFileSync(files.WORLD, JSON.stringify(world))
  writeFileSync(files.DONE, '')
  const { AWS_REGION: _r, AWS_DEFAULT_REGION: _d, VITE_COGNITO_CLIENT_ID: _c, ...clean } = process.env
  const child = spawn(process.execPath, ['--import', 'tsx', script], {
    cwd: join(process.cwd(), 'infra'),
    env: { ...clean, ...files, PATH: `${folder}${delimiter}${process.env.PATH}`, CHECK_WAIT_MS: '1', ...env },
  })
  let said = ''
  child.stdout.on('data', (d) => (said += d))
  child.stderr.on('data', (d) => (said += d))
  child.stdin.end(typed)
  const code = await new Promise((resolve) => child.on('close', resolve))
  return { code, said, done: readFileSync(files.DONE, 'utf8').trim().split('\n').filter(Boolean) }
}

const IN_ORDER = [
  'npm run typecheck',
  'npm run build:api',
  'npx cdk synth --quiet --output=cdk.out',
  'npx cdk --app=cdk.out diff internapp-data internapp-app',
  'npx cdk --app=cdk.out deploy internapp-data --exclusively --require-approval=never',
  'DB_NAME=internapp npm run db:live',
  'npx cdk --app=cdk.out deploy internapp-app --exclusively --require-approval=never',
  'VITE_COGNITO_CLIENT_ID=client1 npx vite build',
  'aws s3 sync dist/assets s3://files/assets --cache-control public, max-age=31536000, immutable',
  'aws s3 cp dist/index.html s3://files/index.html --cache-control no-cache',
]

test('a release does every step in order, and the same again the second time', async () => {
  const first = await start('release.ts')
  expect(first.done).toEqual(IN_ORDER)
  expect(first.said).toContain('It is live at')
  expect(first.code).toBe(0)
  const second = await start('release.ts', { stacks: ['internapp-toolkit', 'internapp-data', 'internapp-app'], freeCopies: 60 })
  expect(second.done).toEqual(IN_ORDER)
  expect(second.code).toBe(0)
})

test.each(['release.ts', 'bootstrap.ts'])('%s refuses root and any other region before doing anything', async (script) => {
  const refusals: [World, Record<string, string>, string][] = [
    [{ arn: 'arn:aws:iam::000000000000:root' }, {}, 'signed in as root'],
    [{ region: 'us-east-1' }, {}, 'points at us-east-1'],
    [{}, { AWS_REGION: 'eu-west-1' }, 'points at eu-west-1'],
  ]
  for (const [world, env, reason] of refusals) {
    const { code, said, done } = await start(script, world, 'yes\n', env)
    expect(said).toContain(reason)
    expect({ code, done }).toEqual({ code: 1, done: [] })
  }
})

test.each(['no\n', '\n', ''])('typing %j changes nothing', async (typed) => {
  const { code, done } = await start('release.ts', {}, typed)
  expect(done).toEqual(IN_ORDER.slice(0, 4))
  expect(code).not.toBe(0)
})

test('it stops where a step fails', async () => {
  const { code, said, done } = await start('release.ts', { failAt: 'db:live' })
  expect(done).toEqual(IN_ORDER.slice(0, 5))
  expect(said).toContain('"Updating the database tables" failed, and nothing after it ran.')
  expect(code).toBe(1)
})

test('it says what to do when the account has no room for our copies, or no setup', async () => {
  const full = await start('release.ts', { freeCopies: 10 })
  expect(full.said).toContain('10 more Lambda copies')
  expect(full.done).toEqual([])
  const bare = await start('release.ts', { stacks: [] })
  expect(bare.said).toContain('npm --prefix infra run bootstrap')
  expect(bare.done).toEqual([])
})

test('an API that answers without CloudFront is reported, not called live', async () => {
  direct = 200
  const { code, said } = await start('release.ts')
  expect(said).toContain('this check failed: Nobody can go around CloudFront')
  expect(said).not.toContain('It is live')
  expect(code).toBe(1)
})

test('the setup is made under our own names', async () => {
  const { done } = await start('bootstrap.ts')
  expect(done).toEqual([
    'npx cdk bootstrap aws://000000000000/ap-south-1 --qualifier=internapp --toolkit-stack-name=internapp-toolkit --tags=project=internapp --termination-protection',
  ])
})
