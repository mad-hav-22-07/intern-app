import { spawn } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { afterEach, beforeEach, expect, test } from 'vitest'

/* The real commands, with `aws`, `npm` and `npx` replaced by a stand-in that only writes down what it was asked. */

type World = {
  arn?: string
  region?: string
  freeCopies?: number
  stacks?: string[]
  /** What a stack's status is, if it isn't CREATE_COMPLETE. */
  status?: Record<string, string>
  resources?: { LogicalResourceId: string; ResourceType: string; PhysicalResourceId: string; ResourceStatus: string }[]
  networks?: number
  zones?: string[]
  /** What CDK says would be destroyed or replaced. */
  losses?: string[]
  /** What the sign-up function answers. */
  signUp?: unknown
  outputs?: Record<string, string>
  /** What the site's stack gives out as well, once it is deployed with our own address. */
  connects?: Record<string, string>
  /** The account was prepared before API Gateway came into the permissions. */
  oldSetUp?: boolean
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
else if (line.startsWith('aws ec2 describe-vpcs')) say({ Vpcs: Array.from({ length: world.networks }, (_, i) => ({ VpcId: 'vpc-' + i })) })
else if (line.startsWith('aws service-quotas get-service-quota --service-code vpc --quota-code L-F678F1CE')) say({ Quota: { Value: 5 } })
else if (line.startsWith('aws rds describe-orderable-db-instance-options --engine aurora-postgresql --engine-version 17.7 --db-instance-class db.serverless'))
  say({ OrderableDBInstanceOptions: world.zones.length ? [{ AvailabilityZones: world.zones.map((Name) => ({ Name })) }] : [] })
else if (line.startsWith('aws cloudformation get-template --stack-name internapp-permissions ')) {
  say({ TemplateBody: { Resources: { DeployTagged: { Action: world.oldSetUp ? 'acm:DescribeCertificate' : 'apigateway:POST' } } } })
} else if (line.startsWith('aws cloudformation describe-stack-resources')) say({ StackResources: world.resources })
else if (line.startsWith('aws acm describe-certificate --certificate-arn arn:aws:acm:1 ')) {
  say({ Certificate: { DomainValidationOptions: [{ ResourceRecord: { Name: '_a1.prep.tensors.in.', Type: 'CNAME', Value: '_b2.acm-validations.aws.' } }] } })
} else if (line.startsWith('aws lambda invoke')) {
  const event = JSON.parse(process.argv[process.argv.indexOf('--payload') + 1])
  if (!line.includes('--function-name internapp-data-PreSignUp1 ') || event.request.userAttributes.email.endsWith('@smail.iitm.ac.in')) process.exit(1)
  writeFileSync(process.argv[process.argv.indexOf('--payload') + 2], JSON.stringify(world.signUp))
  say({ StatusCode: 200, FunctionError: 'Unhandled' })
} else if (line.startsWith('aws cloudformation describe-stacks')) {
  const name = process.argv[process.argv.indexOf('--stack-name') + 1]
  if (!world.stacks.includes(name)) { console.error('Stack with id ' + name + ' does not exist'); process.exit(254) }
  say({ Stacks: [{ StackStatus: world.status[name] ?? 'CREATE_COMPLETE', Outputs: Object.entries(world.outputs).map(([OutputKey, OutputValue]) => ({ OutputKey, OutputValue })) }] })
} else {
  const settings = ['AWS_PROFILE', 'AWS_ACCESS_KEY_ID', 'DB_NAME'].filter((n) => process.env[n]).map((n) => n + '=' + process.env[n])
  appendFileSync(process.env.DONE, [...settings, line].join(' ') + '\\n')
  const losses = world.losses.filter((loss) => line.includes('diff ' + loss.split(':')[0] + ' '))
  if (losses.length) {
    console.error('\\u001b[31mFound ' + losses.length + ' destructive change(s) (--fail-on=destructive):\\n' + losses.map((l) => '  ' + l).join('\\n') + '\\n\\u001b[39m')
    process.exit(1)
  }
  const [, folder, deployed] = /cdk --app=(\\S+) deploy (\\S+)/.exec(line) ?? []
  const outputs = { ...world.outputs, ...(deployed === 'internapp-app' && folder === 'cdk.out' && world.connects) }
  if (deployed) writeFileSync(process.env.WORLD, JSON.stringify({ ...world, outputs, stacks: [...world.stacks, deployed] }))
}
`

let folder: string
let site: ReturnType<typeof createServer>
/** What the stand-in for the live site answers wrongly. */
let wrong: Record<string, string | undefined>
beforeEach(async () => {
  wrong = {}
  folder = mkdtempSync(join(tmpdir(), 'internapp-release-'))
  for (const name of ['aws', 'npm', 'npx']) {
    writeFileSync(join(folder, name), STAND_IN)
    chmodSync(join(folder, name), 0o755)
  }
  writeFileSync(join(folder, 'package.json'), '{"type":"commonjs"}')
  site = createServer((request, response) => {
    if (wrong.moved && request.url!.startsWith('/forum') && request.headers.host!.startsWith('127.') && request.headers['sec-fetch-mode'] === 'navigate') {
      return response.writeHead(302, { location: `${wrong.moved}${request.url}` }).end()
    }
    if (request.url === '/api/health') return response.end('{"ok":true}')
    if (request.method === 'POST') return response.writeHead(401).end('{"error":{"code":"signed_out"}}')
    if (request.url === '/assets/index-a_B-1.js') {
      const headers = { 'content-type': 'text/javascript', 'content-encoding': 'gzip', 'cache-control': 'public, max-age=31536000, immutable', ...wrong }
      return response.writeHead(200, headers).end(gzipSync('1'))
    }
    if (request.url === '/assets/nothing-here.js') return response.writeHead(Number(wrong.missing ?? 404)).end()
    response
      .writeHead(200, { 'content-security-policy': "default-src 'none'", 'cache-control': 'no-cache' })
      .end(`<meta name="cognito-client-id" content="${wrong.client ?? 'client1'}" /><script src="/assets/index-a_B-1.js"></script><div id="root"></div>`)
  })
  await new Promise<void>((resolve) => site.listen(0, '127.0.0.1', resolve))
})
afterEach(() => {
  site.closeAllConnections()
  site.close()
  rmSync(folder, { recursive: true, force: true })
})

const SIGN_UP = {
  LogicalResourceId: 'PreSignUpABC',
  ResourceType: 'AWS::Lambda::Function',
  PhysicalResourceId: 'internapp-data-PreSignUp1',
  ResourceStatus: 'CREATE_COMPLETE',
}
const CERTIFICATE = {
  LogicalResourceId: 'Certificate1',
  ResourceType: 'AWS::CertificateManager::Certificate',
  PhysicalResourceId: 'arn:aws:acm:1',
  ResourceStatus: 'CREATE_IN_PROGRESS',
}
/** A copy of the release with MOVED set in its settings, so that these tests don't depend on what it is today. */
function withMoved(moved: boolean) {
  const copy = join(folder, 'infra')
  mkdirSync(copy, { recursive: true })
  writeFileSync(join(copy, 'package.json'), '{"type":"module"}')
  for (const name of ['release.ts', 'aws.ts', 'settings.ts']) {
    const text = readFileSync(join(process.cwd(), 'infra', name), 'utf8')
    writeFileSync(join(copy, name), name === 'settings.ts' ? text.replace(/MOVED = \w+/, `MOVED = ${moved}`) : text)
  }
  return join(copy, 'release.ts')
}
const portOf = () => (site.address() as AddressInfo).port
/** What the site's stack gives out once our own address is connected. The stand-in answers for both. */
const connected = () => ({ DomainUrl: `http://localhost:${portOf()}`, DomainTarget: 'd-1.execute-api.ap-south-1.amazonaws.com' })

async function start(script: string, changes: World = {}, typed = 'yes\n', env: Record<string, string> = {}, flags: string[] = []) {
  const url = `http://127.0.0.1:${portOf()}`
  const world = {
    arn: 'arn:aws:iam::000000000000:user/internapp-admin',
    freeCopies: 1000,
    stacks: ['internapp-toolkit'],
    resources: [SIGN_UP, CERTIFICATE],
    networks: 1,
    zones: ['ap-south-1a', 'ap-south-1b', 'ap-south-1c'],
    losses: [],
    signUp: { errorType: 'Error', errorMessage: 'Accounts are limited to roll-number @smail.iitm.ac.in addresses.', trace: [] },
    ...changes,
    status: { 'internapp-domain': 'CREATE_IN_PROGRESS', ...changes.status },
    outputs: {
      DatabaseName: 'internapp',
      ClusterArn: 'cluster',
      SecretArn: 'secret',
      ClientId: 'client1',
      SiteUrl: url,
      FunctionUrl: url,
      ...changes.outputs,
    },
  }
  const files = { WORLD: join(folder, 'world.json'), DONE: join(folder, 'done.txt') }
  writeFileSync(files.WORLD, JSON.stringify(world))
  writeFileSync(files.DONE, '')
  const { AWS_REGION: _r, AWS_DEFAULT_REGION: _d, AWS_PROFILE: _p, AWS_ACCESS_KEY_ID: _k, ...clean } = process.env
  const child = spawn(process.execPath, ['--import', 'tsx', script === 'release.ts' ? withMoved(false) : script, ...flags], {
    // Packages are found from here, also for a copy of the script that is somewhere else.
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

const NEW_DOMAIN = 'npx cdk --app=cdk.out diff internapp-domain --exclusively --method=template --fail-on=destructive'
const diffs = (data: string, app: string) => [
  `npx cdk --app=cdk.out diff internapp-data --exclusively --method=${data} --fail-on=destructive`,
  `npx cdk --app=cdk.out diff internapp-app --exclusively --method=${app} --fail-on=destructive`,
]
const BUILT = ['npm run typecheck', 'npm run build:api', 'npx cdk synth --quiet --output=cdk.out']
const DEPLOYED = [
  'npx cdk --app=cdk.out deploy internapp-data --exclusively --require-approval=never',
  'DB_NAME=internapp npm run db:live',
  'npx cdk --app=cdk.out deploy internapp-app --exclusively --require-approval=never',
]
const ASKED = [
  'npx cdk --app=cdk.out deploy internapp-domain --exclusively --require-approval=never --method=prepare-change-set --change-set-name=internapp-certificate',
  'aws cloudformation execute-change-set --stack-name=internapp-domain --change-set-name=internapp-certificate',
]
const SHOWN = [...BUILT, ...diffs('template', 'template'), NEW_DOMAIN]
const IN_ORDER = [...SHOWN, ...DEPLOYED, ...ASKED]
const LIVE = ['internapp-toolkit', 'internapp-data', 'internapp-app', 'internapp-domain']

test('a release does every step in order, and the same again the second time', async () => {
  const first = await start('release.ts')
  expect(first.done).toEqual(IN_ORDER)
  expect(first.said).toContain('It is live at')
  expect(first.code).toBe(0)
  // Nothing is left to make room for, so a full account doesn't matter any more.
  const second = await start('release.ts', { stacks: LIVE, freeCopies: 60, networks: 5, zones: [] })
  expect(second.done).toEqual([...BUILT, ...diffs('change-set', 'auto'), ...DEPLOYED])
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
  const { code, said, done } = await start('release.ts', {}, typed)
  expect(done).toEqual(SHOWN)
  expect(said).toContain('You didn’t say yes, so nothing was changed.')
  expect(code).toBe(1)
})

test('it stops where a step fails', async () => {
  const { code, said, done } = await start('release.ts', { failAt: 'db:live' })
  expect(done).toEqual(IN_ORDER.slice(0, 7))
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

test('a first release needs room for a network and a database AWS has on offer', async () => {
  const networks = await start('release.ts', { networks: 5 })
  expect(networks.said).toContain('has 5 networks in ap-south-1 and may have 5')
  expect(networks.done).toEqual([])
  const zone = await start('release.ts', { zones: ['ap-south-1a'] })
  expect(zone.said).toContain("doesn't offer Aurora PostgreSQL 17.7 on db.serverless in ap-south-1b")
  expect(zone.done).toEqual([])
  // The version checked is the one that is deployed.
  expect(readFileSync(join(process.cwd(), 'infra/data-stack.ts'), 'utf8')).toContain('AuroraPostgresEngineVersion.VER_17_7 ')
})

test('only the Lambda copies still to be set aside count, and the other projects are told what is left', async () => {
  const first = await start('release.ts', { freeCopies: 400 })
  expect(first.said).toContain('Other projects can run 400 Lambda copies at once now, and 355 after this.')
  const short = await start('release.ts', { freeCopies: 144 })
  expect(short.done).toEqual([])
  const again = await start('release.ts', { stacks: ['internapp-toolkit', 'internapp-data'], freeCopies: 140 })
  expect(again.said).toContain('can run 140 Lambda copies at once now, and 100 after this.')
  expect(again.code).toBe(0)
  const live = await start('release.ts', { stacks: LIVE })
  expect(live.said).not.toContain('Other projects')
})

const left = (LogicalResourceId: string, ResourceType: string, PhysicalResourceId: string, ResourceStatus = 'DELETE_FAILED') => ({
  LogicalResourceId, ResourceType, PhysicalResourceId, ResourceStatus,
})
const LEFT = [
  left('DatabaseB269D8BB', 'AWS::RDS::DBCluster', 'cluster-1'),
  left('AccountsA1', 'AWS::Cognito::UserPool', 'ap-south-1_pool'),
  left('internappClaudeKey', 'AWS::SecretsManager::Secret', 'claude-key', 'DELETE_SKIPPED'),
  left('DatabaseSecret1', 'AWS::SecretsManager::Secret', 'password'),
]
/** The aws commands it printed, without the region that each one has to end with. */
const commands = (said: string) =>
  said.split('\n').filter((line) => line.startsWith('  aws ')).map((line) => {
    expect(line).toMatch(/ --region ap-south-1$/)
    return line.trim().replace(' --region ap-south-1', '')
  })
const CLEARED = [
  'aws rds modify-db-cluster --db-cluster-identifier cluster-1 --no-deletion-protection --apply-immediately',
  'aws cognito-idp update-user-pool --user-pool-id ap-south-1_pool --deletion-protection INACTIVE',
  'aws cognito-idp delete-user-pool --user-pool-id ap-south-1_pool',
  'aws cloudformation update-termination-protection --stack-name internapp-data --no-enable-termination-protection',
  'aws cloudformation delete-stack --stack-name internapp-data',
  'aws cloudformation wait stack-delete-complete --stack-name internapp-data',
  'aws secretsmanager delete-secret --secret-id claude-key',
]

test.each(['ROLLBACK_COMPLETE', 'ROLLBACK_FAILED', 'CREATE_FAILED', 'REVIEW_IN_PROGRESS'])(
  'after a first deploy that ended in %s it stops and says how to clear it',
  async (state) => {
    const world = { stacks: ['internapp-toolkit', 'internapp-data'], status: { 'internapp-data': state }, resources: LEFT }
    const { code, said, done } = await start('release.ts', world)
    expect({ code, done }).toEqual({ code: 1, done: [] })
    expect(said).toContain('No student data can be lost')
    expect(commands(said).slice(1)).toEqual(CLEARED)
    // What AWS removed already needs no step.
    const gone = await start('release.ts', { ...world, resources: LEFT.map((r) => ({ ...r, ResourceStatus: 'DELETE_COMPLETE' })) })
    expect(commands(gone.said).slice(1)).toEqual(CLEARED.slice(3, 6))
  },
)

test('a half-deleted stack is said to risk student data, and a copy of the database comes first', async () => {
  const { code, said, done } = await start('release.ts', { stacks: LIVE, status: { 'internapp-data': 'DELETE_FAILED' }, resources: LEFT })
  expect({ code, done }).toEqual({ code: 1, done: [] })
  expect(said).toContain('STUDENT DATA COULD BE LOST')
  expect(commands(said)[1]).toContain('rds create-db-cluster-snapshot --db-cluster-identifier cluster-1')
  expect(commands(said).slice(3)).toEqual(CLEARED)
})

test.each([
  ['UPDATE_ROLLBACK_FAILED', 'aws cloudformation continue-update-rollback --stack-name internapp-data'],
  ['UPDATE_FAILED', 'aws cloudformation rollback-stack --stack-name internapp-data'],
  ['IMPORT_ROLLBACK_FAILED', undefined],
  ['UPDATE_IN_PROGRESS', undefined],
])('a live stack in %s is never told to be deleted', async (state, step) => {
  const { code, said, done } = await start('release.ts', { stacks: LIVE, status: { 'internapp-data': state }, resources: LEFT })
  expect({ code, done }).toEqual({ code: 1, done: [] })
  expect(said).not.toMatch(/ delete-|--no-deletion-protection/)
  if (step) expect(commands(said)[1]).toBe(step)
})

test('after a first site stack that AWS undid, it says how to clear exactly what is left: an empty bucket', async () => {
  const gone = [
    left('ApiF70053CD', 'AWS::Lambda::Function', 'internapp-app-Api-1', 'DELETE_COMPLETE'),
    left('ApiLogs3D05D88B', 'AWS::Logs::LogGroup', 'internapp-app-ApiLogs-1', 'DELETE_COMPLETE'),
    left('FilesPolicy1', 'AWS::S3::BucketPolicy', 'files-1', 'DELETE_COMPLETE'),
    { ...left('Site1', 'AWS::CloudFront::Distribution', '', 'DELETE_COMPLETE'), PhysicalResourceId: undefined as never },
  ]
  const { code, said, done } = await start('release.ts', {
    stacks: LIVE,
    status: { 'internapp-app': 'ROLLBACK_COMPLETE' },
    resources: [...gone, left('Files1', 'AWS::S3::Bucket', 'files-1', 'DELETE_SKIPPED')],
  })
  expect({ code, done }).toEqual({ code: 1, done: [] })
  expect(said).not.toMatch(/--stack-name internapp-data|RDS/)
  expect(commands(said).slice(1)).toEqual([
    'aws cloudformation delete-stack --stack-name internapp-app',
    'aws cloudformation wait stack-delete-complete --stack-name internapp-app',
    'aws s3 rb s3://files-1 --force',
  ])
})

const run = (flags: string[], world: World = {}) => start('release.ts', world, '', {}, flags)

test('--plan shows the changes and stops, also before our setup is there', async () => {
  const plan = await run(['--plan'])
  expect(plan.done).toEqual(SHOWN)
  expect(plan.said).toContain('Nothing was changed. To put this live: npm run release')
  expect(plan.code).toBe(0)
  const bare = await run(['--plan'], { stacks: [] })
  expect(bare.done).toEqual(SHOWN)
  expect(bare.said).toContain('npm --prefix infra run bootstrap')
})

test('--yes shows the changes, then deploys without a terminal', async () => {
  const { code, done } = await run(['--yes'])
  expect(done).toEqual(IN_ORDER)
  expect(code).toBe(0)
})

test.each([[['--force']], [['--plan', '--yes']]])('%j is refused', async (flags) => {
  const { code, done } = await run(flags)
  expect({ code, done }).toEqual({ code: 1, done: [] })
})

test.each([
  'internapp-data: AWS::RDS::DBCluster Database DatabaseB269D8BB will be replaced',
  'internapp-data: AWS::RDS::DBInstance Database/Writer DatabaseWriter1 may be replaced',
  'internapp-data: AWS::Cognito::UserPool Accounts AccountsA1 will be orphaned',
  'internapp-data: AWS::SecretsManager::Secret internappClaudeKey internappClaudeKey will be destroyed',
])('--yes refuses when "%s"', async (loss) => {
  const shown = [...BUILT, ...diffs('change-set', 'auto')]
  const { code, said, done } = await run(['--yes'], { stacks: LIVE, losses: [loss] })
  expect(done).toEqual(shown)
  expect(said).toContain(`THIS CAN LOSE STUDENT DATA, ACCOUNTS OR A KEY:\n${loss}`)
  expect(said).toContain('--yes never does that')
  expect(code).toBe(1)
  // Someone who read it can still say yes.
  expect((await start('release.ts', { stacks: LIVE, losses: [loss] })).code).toBe(0)
})

test('--yes goes on when only something that can be made again is replaced, and stops when CDK could not compare', async () => {
  const losses = ['internapp-app: AWS::Lambda::Permission Api/Invoke ApiInvoke1 will be replaced']
  expect((await run(['--yes'], { stacks: LIVE, losses })).code).toBe(0)
  const { said, done } = await run(['--yes'], { stacks: LIVE, failAt: 'diff internapp-data' })
  expect(said).toContain("CDK couldn't say what would change in internapp-data")
  expect(done).toEqual(BUILT)
})

test('the chosen profile reaches every step, and keys left in the terminal reach none', async () => {
  const { code, done } = await start('release.ts', {}, 'yes\n', { AWS_PROFILE: 'internapp', AWS_ACCESS_KEY_ID: 'someone-else' })
  expect(done).toEqual(IN_ORDER.map((line) => `AWS_PROFILE=internapp ${line}`))
  expect(code).toBe(0)
  const failed = { stacks: LIVE, status: { 'internapp-data': 'UPDATE_FAILED' } }
  const { said } = await start('release.ts', failed, '', { AWS_PROFILE: 'internapp' })
  expect(said).toContain('rollback-stack --stack-name internapp-data --region ap-south-1 --profile internapp')
})

test('a sign-up function that crashes is reported, not called live', async () => {
  const { code, said } = await start('release.ts', {
    signUp: { errorType: 'Error', errorMessage: 'Dynamic require of "node:https" is not supported' },
  })
  expect(said).toContain('nobody can sign up')
  expect(said).toContain('Dynamic require of')
  expect(said).not.toContain('It is live')
  expect(code).toBe(1)
})

test.each([
  ['/forum opens our page', { client: 'another' }],
  ["The page's script arrives compressed", { 'cache-control': 'no-cache' }],
  ["The page's script arrives compressed", { 'content-type': 'text/html' }],
  ['A file that is not there is a 404', { missing: '200' }],
])('a site that fails "%s" is reported, not called live', async (what, answers) => {
  wrong = answers
  const { code, said } = await start('release.ts')
  expect(said).toContain(`this check failed: ${what}`)
  expect(said).not.toContain('It is live')
  expect(code).toBe(1)
})

/* Our own address, in the order it comes to life. */

const RECORD = ['  Type:  CNAME', '  Name:  _a1.prep', '  Value: _b2.acm-validations.aws']
const POINTS = ['  Type:  CNAME', '  Name:  prep', '  Value: d-1.execute-api.ap-south-1.amazonaws.com']
const records = (said: string) => said.split('\n').filter((line) => /^  (Type|Name|Value): /.test(line))
const ready = (outputs = {}): World => ({
  stacks: LIVE,
  status: { 'internapp-domain': 'CREATE_COMPLETE' },
  outputs: { CertificateArn: 'arn:aws:acm:1', ...outputs },
})

test('the first release asks for the certificate without waiting for it, and shows the record that proves the domain', async () => {
  const { code, said, done } = await start('release.ts')
  expect(done.slice(-2)).toEqual(ASKED)
  expect(records(said)).toEqual(RECORD)
  expect(said).toContain('its list then shows _a1.prep.tensors.in.')
  expect(code).toBe(0)
})

test('while the certificate waits, the site is released without the address and the record is shown again', async () => {
  for (const flags of [['--plan'], ['--yes']]) {
    const { code, said, done } = await run(flags, { stacks: LIVE })
    expect(done).toEqual([...BUILT, ...diffs('change-set', 'auto'), ...(flags[0] === '--yes' ? DEPLOYED : [])])
    expect(records(said)).toEqual(RECORD)
    expect(code).toBe(0)
  }
})

test('a certificate that never came does not stop the site, and is said how to clear', async () => {
  const { code, said } = await run(['--yes'], { stacks: LIVE, status: { 'internapp-domain': 'ROLLBACK_COMPLETE' } })
  expect(code).toBe(0)
  expect(commands(said)).toEqual([
    'aws cloudformation delete-stack --stack-name internapp-domain',
    'aws cloudformation wait stack-delete-complete --stack-name internapp-domain',
  ])
})

const CONNECTS = [...BUILT.slice(0, 2), `${BUILT[2]} --context=certificate=arn:aws:acm:1`, 'npx cdk synth --quiet --output=cdk.out/site']
const SITE_FIRST = 'npx cdk --app=cdk.out/site deploy internapp-app --exclusively --require-approval=never'

test('with the certificate the site goes live first, then the address is connected, and the record that leads to it is shown', async () => {
  const plan = await run(['--plan'], ready())
  expect(plan.said).toContain('The release connects the address')
  // Nobody has added the record yet, so nothing answers there.
  const { code, said, done } = await run(['--yes'], { ...ready(), connects: { ...connected(), DomainUrl: 'http://127.0.0.1:9' } })
  expect(done).toEqual([...CONNECTS, ...diffs('change-set', 'auto'), ...DEPLOYED.slice(0, 2), SITE_FIRST, DEPLOYED[2]])
  expect(records(said)).toEqual(POINTS)
  expect(said).toContain(`It is live at http://127.0.0.1:${portOf()}`)
  expect(code).toBe(0)
})

test('when API Gateway fails, the new version of the site is live and checked all the same', async () => {
  const { code, said, done } = await run(['--yes'], { ...ready(), failAt: '--app=cdk.out deploy internapp-app' })
  expect(done.at(-1)).toBe(SITE_FIRST)
  expect(said).toMatch(/A saved change reaches the API[^\n]+ works[^]+The site is live at [^]+"Connecting prep.tensors.in" failed/)
  expect(code).toBe(1)
})

test('without the permissions for API Gateway the site goes out without the address, and it says what to run', async () => {
  for (const flags of [['--plan'], ['--yes']]) {
    const { code, said, done } = await run(flags, { ...ready(), oldSetUp: true })
    expect(done).toEqual([...BUILT, ...diffs('change-set', 'auto'), ...(flags[0] === '--yes' ? DEPLOYED : [])])
    expect(said).toContain('Run this once: npm --prefix infra run bootstrap')
    expect(code).toBe(0)
  }
})

test.each(['ROLLBACK_IN_PROGRESS', 'DELETE_IN_PROGRESS', 'DELETE_FAILED'])('no record is asked for while the certificate is in %s', async (state) => {
  const { code, said } = await run(['--yes'], { stacks: LIVE, status: { 'internapp-domain': state } })
  expect(records(said)).toEqual([])
  expect(said).toContain(`is in ${state}. Add no record now.`)
  expect(code).toBe(0)
})

test('once the address answers it is checked like the first one, and the next step is the live test', async () => {
  const { code, said, done } = await run(['--yes'], { ...ready(connected()), oldSetUp: true })
  expect(done).toEqual([...CONNECTS.slice(0, 3), ...diffs('change-set', 'auto'), ...DEPLOYED])
  expect(said).toContain(`npm run test:live -- ${connected().DomainUrl}`)
  expect(said.split('A saved change reaches the API')).toHaveLength(3)
  expect(records(said)).toEqual([])
  expect(code).toBe(0)
})

test('a release never takes away an address that is in use', async () => {
  for (const world of [{ stacks: LIVE.slice(0, 3) }, { stacks: LIVE, status: { 'internapp-domain': 'DELETE_FAILED' } }]) {
    const { code, said, done } = await run(['--yes'], { ...world, outputs: connected() })
    expect({ code, done }).toEqual({ code: 1, done: [] })
    expect(said).toContain('this release would take it off')
  }
})

const runMoved = (world: World) => start(withMoved(true), world, '', {}, ['--yes'])

test('the site moves only to an address that answers', async () => {
  const { code, said, done } = await runMoved(ready({ ...connected(), DomainUrl: 'http://127.0.0.1:9' }))
  expect({ code, done }).toEqual({ code: 1, done: [] })
  expect(said).toContain("that doesn't answer")
})

test('after the move the old address must lead to the same page at the new one', async () => {
  const { DomainUrl } = connected()
  const world = ready({ ...connected(), SiteUrl: DomainUrl })
  const stays = await runMoved(world)
  expect(stays.said).toContain('this check failed: A page at the old address leads to the new one')
  expect(stays.code).toBe(1)
  wrong = { moved: DomainUrl }
  const { code, said } = await runMoved(world)
  expect(said).toContain(`It is live at ${DomainUrl}`)
  expect(code).toBe(0)
})

test('the setup is made under our own names, with its limits first', async () => {
  const { code, done } = await start('bootstrap.ts', { networks: 2 })
  const policy = 'arn:aws:iam::000000000000:policy/internapp-deploy'
  expect(done).toEqual([
    'npx cdk deploy internapp-permissions --require-approval=never --context=othersNetworks=vpc-0,vpc-1',
    'npx cdk bootstrap aws://000000000000/ap-south-1 --qualifier=internapp --toolkit-stack-name=internapp-toolkit --tags=project=internapp ' +
      `--cloudformation-execution-policies=${policy}-named,${policy}-tagged,${policy}-never --context=othersNetworks=vpc-0,vpc-1`,
    `aws iam attach-role-policy --role-name=cdk-internapp-deploy-role-000000000000-ap-south-1 --policy-arn=${policy}-never`,
    'aws cloudformation update-termination-protection --enable-termination-protection --stack-name=internapp-permissions',
    'aws cloudformation update-termination-protection --enable-termination-protection --stack-name=internapp-toolkit',
  ])
  expect(code).toBe(0)
})
