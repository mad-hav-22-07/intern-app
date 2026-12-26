// Puts the whole site live, in the order that never leaves a new API with old tables: npm run release
// `npm run release -- --plan` only shows what would change. `npm run release -- --yes` doesn't ask, and
// refuses if a database, the accounts or the Claude key would be lost.
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { setTimeout as wait } from 'node:timers/promises'
import { AS_YOU, checkCaller, findStack, INFRA, main, read, ROOT, run, runAndRead, stackOutputs, Stop } from './aws'
import { COPIES, MOVED, REGION, SITE_HOST, ZONES } from './settings'

const DATA = 'internapp-data'
const APP = 'internapp-app'
const DOMAIN = 'internapp-domain'

/** The one in data-stack.ts. */
const POSTGRES = '17.7'

/** What a student or the owner would lose for good. */
const PRECIOUS = ['AWS::RDS::DBCluster', 'AWS::RDS::DBInstance', 'AWS::Cognito::UserPool', 'AWS::SecretsManager::Secret']

const READY = /^(CREATE|UPDATE|UPDATE_ROLLBACK|IMPORT|IMPORT_ROLLBACK)_COMPLETE$/
/** AWS never finished making it, so nothing was ever live on it. */
const NEVER_FINISHED = ['ROLLBACK_COMPLETE', 'ROLLBACK_FAILED', 'CREATE_FAILED', 'REVIEW_IN_PROGRESS']

type Resource = { ResourceType: string; LogicalResourceId: string; PhysicalResourceId?: string; ResourceStatus: string }

const resourcesOf = (stack: string) =>
  read<{ StackResources: Resource[] }>('cloudformation', 'describe-stack-resources', '--stack-name', stack).StackResources

/** An aws command to copy, for the same sign-in and region as this one. */
const command = (words: string) =>
  `  aws ${words} --region ${REGION}${process.env.AWS_PROFILE ? ` --profile ${process.env.AWS_PROFILE}` : ''}`

/** The commands that remove a stack AWS can't build on, for what is really left in it. */
function clearing(stack: string) {
  const resources = resourcesOf(stack).filter((r) => r.PhysicalResourceId && r.ResourceStatus !== 'DELETE_COMPLETE')
  const left = (type: string, name = '') =>
    resources.filter((r) => r.ResourceType === type && r.LogicalResourceId.startsWith(name)).map((r) => r.PhysicalResourceId)
  return [
    ...left('AWS::RDS::DBCluster').map((id) =>
      command(`rds modify-db-cluster --db-cluster-identifier ${id} --no-deletion-protection --apply-immediately`)),
    ...left('AWS::Cognito::UserPool').flatMap((id) => [
      command(`cognito-idp update-user-pool --user-pool-id ${id} --deletion-protection INACTIVE`),
      command(`cognito-idp delete-user-pool --user-pool-id ${id}`),
    ]),
    ...(stack === DATA
      ? [command(`cloudformation update-termination-protection --stack-name ${stack} --no-enable-termination-protection`)]
      : []),
    command(`cloudformation delete-stack --stack-name ${stack}`),
    command(`cloudformation wait stack-delete-complete --stack-name ${stack}`),
    // Deleting the stack leaves these two behind.
    ...left('AWS::SecretsManager::Secret', 'internappClaudeKey').map((id) => command(`secretsmanager delete-secret --secret-id ${id}`)),
    ...left('AWS::S3::Bucket').map((id) => command(`s3 rb s3://${id} --force`)),
  ].join('\n')
}

/** Stops with the way out if AWS would refuse to deploy over the stack. True if it is there. */
function checkStack(name: string): boolean {
  const status = findStack(name)?.StackStatus
  if (!status) return false
  if (READY.test(status)) return true

  const why = command(
    `cloudformation describe-stack-events --stack-name ${name} --output table ` +
      `--query "StackEvents[?contains(ResourceStatus,'FAILED')].[LogicalResourceId,ResourceStatusReason]"`,
  )
  const start = `The stack ${name} is in ${status}, so AWS won't deploy to it. Nothing was changed.`
  if (NEVER_FINISHED.includes(status)) {
    throw new Stop(
      `${start}\nNo student data can be lost: AWS never finished making this stack, so the site never ran on it.\n\n` +
        `See what went wrong, and put that right first:\n${why}\n\nThen clear it, one line at a time:\n${clearing(name)}\n\n` +
        `Then run the release again.${name === DATA ? ' If RDS keeps a last snapshot of the empty database, you can delete that too.' : ''}`,
    )
  }
  if (status.endsWith('_IN_PROGRESS')) {
    throw new Stop(`${start} It is still busy, perhaps with someone else's release. Wait until it is done, then run this again.`)
  }
  if (status === 'DELETE_FAILED') {
    const databases = resourcesOf(name).filter((r) => r.ResourceType === 'AWS::RDS::DBCluster' && r.ResourceStatus !== 'DELETE_COMPLETE')
    const copies = databases.flatMap(({ PhysicalResourceId: id }) => [
      command(`rds create-db-cluster-snapshot --db-cluster-identifier ${id} --db-cluster-snapshot-identifier internapp-before-clearing`),
      command('rds wait db-cluster-snapshot-available --db-cluster-snapshot-identifier internapp-before-clearing'),
    ])
    throw new Stop(
      `${start} Someone began to delete it, and AWS stopped part-way.\n` +
        (name === DATA
          ? 'STUDENT DATA COULD BE LOST. If students ever used the site, their work and accounts may still be in this stack.\n' +
            'The steps below delete both. A snapshot can bring the database back, but nothing brings the accounts back.\n'
          : `No student data can be lost: that is all in ${DATA}, which these steps don't touch.\n`) +
        `\nSee what stopped it:\n${why}\n` +
        (copies.length ? `\nKeep a copy of the database first:\n${copies.join('\n')}\n` : '') +
        `\nThen clear it, one line at a time:\n${clearing(name)}\n\nThen run the release again.`,
    )
  }
  const undo = { UPDATE_FAILED: 'rollback-stack', UPDATE_ROLLBACK_FAILED: 'continue-update-rollback' }[status]
  throw new Stop(
    `${start}\n${name === DATA ? 'Student data is still in it. ' : ''}DO NOT DELETE THIS STACK.\n\nSee what went wrong, and put that right first:\n${why}\n` +
      (undo
        ? `\nThen take it back to how it was before the last release. This deletes no student data:\n${command(`cloudformation ${undo} --stack-name ${name}`)}\n` +
          `${command(`cloudformation wait stack-rollback-complete --stack-name ${name}`)}\n\nThen run the release again.`
        : '\nThen open the stack in CloudFormation, which says what it can do from here.'),
  )
}

/** The two things that would stop a first deploy half-way. */
function checkRoom() {
  const { Vpcs } = read<{ Vpcs: unknown[] }>('ec2', 'describe-vpcs')
  const { Quota } = read<{ Quota: { Value: number } }>(
    'service-quotas', 'get-service-quota', '--service-code', 'vpc', '--quota-code', 'L-F678F1CE',
  )
  if (Vpcs.length >= Quota.Value) {
    throw new Stop(
      `This account has ${Vpcs.length} networks in ${REGION} and may have ${Quota.Value}, so there is no room for the database's. ` +
        'Ask AWS to raise "VPCs per Region", under Service Quotas. Don\'t delete one: they belong to other projects.',
    )
  }
  const { OrderableDBInstanceOptions } = read<{ OrderableDBInstanceOptions: { AvailabilityZones: { Name: string }[] }[] }>(
    'rds', 'describe-orderable-db-instance-options',
    '--engine', 'aurora-postgresql', '--engine-version', POSTGRES, '--db-instance-class', 'db.serverless',
  )
  const sold = OrderableDBInstanceOptions.flatMap((o) => o.AvailabilityZones.map((zone) => zone.Name))
  const missing = ZONES.filter((zone) => !sold.includes(zone))
  if (missing.length) {
    throw new Stop(`AWS doesn't offer Aurora PostgreSQL ${POSTGRES} on db.serverless in ${missing.join(' and ')}, which data-stack.ts asks for.`)
  }
}

/**
 * AWS refuses to set copies aside if fewer than 100 would be left for everyone else. Returns what this
 * release takes from the other projects, or null if ours are set aside already.
 */
function checkCopies(hasData: boolean, hasApp: boolean): string | null {
  const ours = COPIES ? (hasData ? 0 : COPIES.signUp) + (hasApp ? 0 : COPIES.api) : 0
  if (!ours) return null
  const { AccountLimit } = read<{ AccountLimit: { UnreservedConcurrentExecutions: number } }>('lambda', 'get-account-settings')
  const free = AccountLimit.UnreservedConcurrentExecutions
  if (free < ours + 100) {
    throw new Stop(
      `This account lets ${free} more Lambda copies run at once, and ${ours + 100} are needed before AWS will set ours aside. ` +
        'Ask AWS to raise "Concurrent executions" for Lambda, under Service Quotas. The comment in infra/settings.ts explains the other choice.',
    )
  }
  return `Other projects can run ${free} Lambda copies at once now, and ${free - ours} after this.`
}

/** Shows what a stack's deploy would change, and returns what would be destroyed or replaced. */
function showChanges(stack: string, method: string): string[] {
  const color = process.stdout.isTTY ? ['--color'] : []
  const { worked, text } = runAndRead(
    `What would change in ${stack}`,
    'npx',
    ['cdk', '--app=cdk.out', 'diff', stack, '--exclusively', `--method=${method}`, '--fail-on=destructive', ...color],
    INFRA,
  )
  if (worked) return []
  // CDK ends with a list of them, and fails the same way when it couldn't compare at all.
  const count = Number(/Found (\d+) destructive change/.exec(text)?.[1])
  const found = text.split('\n').filter((line) => line.startsWith(`  ${stack}: `)).map((line) => line.trim())
  if (!count || found.length !== count) throw new Stop(`CDK couldn't say what would change in ${stack}. The reason is above. Nothing was changed.`)
  return found
}

async function sayYes() {
  const terminal = createInterface({ input: process.stdin, output: process.stdout })
  const answer = await Promise.race([
    terminal.question('\nRead the changes above. Type yes to put this live: '),
    once(terminal, 'close').then(() => ''),
  ])
  terminal.close()
  if (answer.trim().toLowerCase() !== 'yes') throw new Stop('You didn’t say yes, so nothing was changed.')
}

function outputsOf(stack: string) {
  const outputs = stackOutputs(stack)
  if (!outputs) throw new Stop(`The stack ${stack} isn't there, though deploying it worked. Look at it in CloudFormation.`)
  return outputs
}

const pause = () => wait(Number(process.env.CHECK_WAIT_MS ?? 5000))

const answers = (url: string) =>
  fetch(`${url}/api/health`, { signal: AbortSignal.timeout(10_000) }).then(async (reply) => (await reply.text()) === '{"ok":true}', () => false)

/** False until `npm run bootstrap` has run since API Gateway came into permissions-stack.ts. */
const mayConnect = () =>
  JSON.stringify(read('cloudformation', 'get-template', '--stack-name', 'internapp-permissions')).includes('apigateway:')

/**
 * The certificate for our own address, if AWS has made it and a release may use it. Until then the site goes out without
 * that address, so this stops only if a release would take away what students already use.
 */
async function findCertificate(app: Record<string, string>): Promise<string | undefined> {
  const status = findStack(DOMAIN)?.StackStatus
  const certificate = READY.test(status ?? '') ? outputsOf(DOMAIN).CertificateArn : undefined
  if (app.DomainUrl && !certificate) {
    throw new Stop(
      `The site is on ${SITE_HOST}, and this release would take it off: the stack ${DOMAIN}, with its certificate, is ` +
        `${status ? `in ${status}` : 'gone'}. Nothing was changed. Look at it in CloudFormation.`,
    )
  }
  if (MOVED && !(app.DomainUrl && (await answers(app.DomainUrl)))) {
    throw new Stop(
      `MOVED in infra/settings.ts sends everyone to ${SITE_HOST}, and that doesn't answer. Nothing was changed. ` +
        'Set it to false and release, and the site stays at the function’s address.',
    )
  }
  return certificate && (app.DomainUrl || mayConnect()) ? certificate : undefined
}

/** The record that proves to AWS that the domain is ours. AWS needs a moment to say what it is. */
async function proof() {
  for (let i = 0; i < 12; i++) {
    if (i) await pause()
    const id = resourcesOf(DOMAIN).find((r) => r.ResourceType === 'AWS::CertificateManager::Certificate')?.PhysicalResourceId
    if (!id?.startsWith('arn:')) continue
    const { Certificate } = read<{ Certificate: { DomainValidationOptions?: { ResourceRecord?: { Name: string; Value: string } }[] } }>(
      'acm', 'describe-certificate', '--certificate-arn', id,
    )
    const record = Certificate.DomainValidationOptions?.[0]?.ResourceRecord
    if (record) return record
  }
  return null
}

/** As Netlify wants it: it puts the domain behind the name itself, and wants no dot at the end. */
function showRecord(why: string, name: string, value: string) {
  const zone = SITE_HOST.slice(SITE_HOST.indexOf('.'))
  const whole = name.replace(/\.$/, '')
  console.log(
    `\n== For ${SITE_HOST}: add this record in Netlify\n${why}\nIn Netlify: Domains, then ${zone.slice(1)}, then Add new record.\n` +
      `  Type:  CNAME\n  Name:  ${whole.slice(0, -zone.length)}\n  Value: ${value.replace(/\.$/, '')}\n` +
      `Netlify adds ${zone} to the name itself, so its list then shows ${whole}. Leave every other record as it is.`,
  )
}

/** Says what is left to do for our own address, and by whom. */
async function showNextStep(app: Record<string, string>) {
  const status = findStack(DOMAIN)?.StackStatus
  if (!status) return console.log(`\nThe release will also ask AWS for the certificate for ${SITE_HOST}. The site doesn't wait for it.`)
  if (NEVER_FINISHED.includes(status)) {
    return console.log(
      `\nAWS did not make the certificate for ${SITE_HOST} (${status}). It waits 72 hours for the record. The site itself is not affected.\n` +
        `Clear it, one line at a time, then run the release again for a new record:\n${clearing(DOMAIN)}`,
    )
  }
  if (status !== 'CREATE_IN_PROGRESS' && !READY.test(status)) {
    return console.log(`\nThe stack ${DOMAIN}, with the certificate for ${SITE_HOST}, is in ${status}. Add no record now. Run this again in a few minutes.`)
  }
  if (!READY.test(status)) {
    const record = await proof()
    if (!record) return console.log(`\nAWS hasn't said yet how to prove that ${SITE_HOST} is ours. Run this again in a few minutes.`)
    showRecord('It proves to AWS that the domain is ours. Leave it there for good: AWS looks again each time it renews the certificate.', record.Name, record.Value)
    return console.log('AWS usually sees it within half an hour. Then run the release again, and it connects the address.')
  }
  if (!app.DomainUrl) {
    return console.log(
      `\nThe certificate for ${SITE_HOST} is ready. ` +
        (mayConnect()
          ? 'The release connects the address and then prints its record.'
          : `A release may not use API Gateway yet, so it leaves the address out. Run this once: ${AS_YOU}npm --prefix infra run bootstrap. Then release again.`),
    )
  }
  if (!(await answers(app.DomainUrl))) {
    showRecord('It leads the address to our site.', SITE_HOST, app.DomainTarget)
    return console.log(`Wait until ${app.DomainUrl} opens, which can take an hour. Then run the release again, and it checks the address.`)
  }
  if (!MOVED) {
    console.log(
      `\n${app.DomainUrl} works. Try all of it: npm run test:live -- ${app.DomainUrl}\n` +
        'If that passes, set MOVED to true in infra/settings.ts and release once more. Pages at the old address then lead there.',
    )
  }
}

/** As a browser opens a page. fetch always says that it doesn't, and the old address sends only opened pages on. */
const openPage = (url: string, { signal }: RequestInit) =>
  new Promise<Response>((resolve, reject) => {
    const { get } = url.startsWith('https:') ? https : http
    get(url, { signal: signal ?? undefined, headers: { 'sec-fetch-mode': 'navigate' } }, (reply) => {
      reply.resume()
      resolve(new Response(null, { status: reply.statusCode, headers: { location: reply.headers.location ?? '' } }))
    }).on('error', reject)
  })

/** Tries for a minute, because a new address can take a moment to work. Returns what it answered. */
async function check(
  what: string,
  url: string,
  request: RequestInit,
  isRight: (reply: Response, text: string) => boolean,
  ask: (url: string, request: RequestInit) => Promise<Response> = fetch,
) {
  let seen = ''
  for (let i = 0; i < 12; i++) {
    if (i) await pause()
    try {
      const reply = await ask(url, { ...request, signal: AbortSignal.timeout(50_000) })
      const text = await reply.text()
      if (isRight(reply, text)) {
        console.log(`  ${what} ... works`)
        return text
      }
      seen = `${reply.status} ${text.slice(0, 200)}`
    } catch (error) {
      seen = String(error)
    }
  }
  throw new Stop(`Everything was deployed, but this check failed: ${what}. ${url} answered: ${seen}`)
}

/** Asks one address of the site for each kind of thing it sends. */
async function checkAddress(url: string, clientId: string) {
  await check('The API answers', `${url}/api/health`, {}, (_reply, text) => text === '{"ok":true}')
  const page = await check('/forum opens our page, set to our user pool', `${url}/forum`, {}, (reply, text) =>
    reply.ok && text.includes('id="root"') && text.includes(`content="${clientId}"`) &&
    reply.headers.has('content-security-policy') && reply.headers.get('cache-control') === 'no-cache')
  const script = /\/assets\/[\w.-]+\.js/.exec(page)?.[0]
  await check("The page's script arrives compressed, to be kept for a year", `${url}${script}`, {}, (reply) =>
    reply.ok && /^text\/javascript/.test(reply.headers.get('content-type') ?? '') &&
    /^(br|gzip)$/.test(reply.headers.get('content-encoding') ?? '') &&
    reply.headers.get('cache-control') === 'public, max-age=31536000, immutable')
  await check('A file that is not there is a 404', `${url}/assets/nothing-here.js`, {}, (reply) => reply.status === 404)
  const body = '{}'
  await check(
    'A saved change reaches the API, and its error comes back as ours',
    `${url}/api/forum/posts`,
    {
      method: 'POST',
      body,
      headers: {
        'content-type': 'application/json',
        'x-login': 'Bearer nobody',
        'x-amz-content-sha256': createHash('sha256').update(body).digest('hex'),
      },
    },
    (reply, text) => reply.status === 401 && text.includes('signed_out'),
  )
}

/** Asks the real function about an address it must refuse. That writes nothing and makes no account. */
function checkSignUp() {
  const name = resourcesOf(DATA).find((r) => r.ResourceType === 'AWS::Lambda::Function' && r.LogicalResourceId.startsWith('PreSignUp'))
    ?.PhysicalResourceId
  if (!name) throw new Stop(`Everything was deployed, but ${DATA} has no sign-up function, so nobody can sign up.`)
  const event = {
    triggerSource: 'PreSignUp_SignUp',
    request: { userAttributes: { email: 'release-check@example.com' } },
    response: { autoConfirmUser: false, autoVerifyEmail: false, autoVerifyPhone: false },
  }
  const folder = mkdtempSync(join(tmpdir(), 'internapp-sign-up-'))
  try {
    const file = join(folder, 'answer.json')
    read('lambda', 'invoke', '--function-name', name, '--cli-binary-format', 'raw-in-base64-out', '--payload', JSON.stringify(event), file)
    const answer = readFileSync(file, 'utf8')
    if (!answer.includes('Accounts are limited to')) {
      throw new Stop(`Everything was deployed, but nobody can sign up: the sign-up function didn't refuse a wrong address the way ours does. It answered: ${answer.slice(0, 500)}`)
    }
  } finally {
    rmSync(folder, { recursive: true })
  }
  console.log('  The sign-up function loads and refuses a wrong address ... works')
}

await main(async () => {
  const asked = process.argv.slice(2)
  const [mode] = asked
  if (asked.length > 1 || (mode && mode !== '--plan' && mode !== '--yes')) {
    throw new Stop('Use one of these: npm run release, npm run release -- --plan, or npm run release -- --yes')
  }
  checkCaller()
  const isSetUp = READY.test(findStack('internapp-toolkit')?.StackStatus ?? '')
  const setUpFirst = `This account has no CDK setup of ours yet. Run this once first: ${AS_YOU}npm --prefix infra run bootstrap`
  if (!isSetUp && mode !== '--plan') throw new Stop(setUpFirst)
  const hasData = checkStack(DATA)
  const hasApp = checkStack(APP)
  if (!hasData) checkRoom()
  const copies = checkCopies(hasData, hasApp)
  const before = hasApp ? outputsOf(APP) : {}
  const certificate = await findCertificate(before)
  const connects = Boolean(certificate && !before.DomainUrl)
  const hasDomain = Boolean(findStack(DOMAIN))

  run('Checking the types', 'npm', ['run', 'typecheck'])
  run('Building the API and the site', 'npm', ['run', 'build:api'])
  run('Working out the AWS setup', 'npx', ['cdk', 'synth', '--quiet', '--output=cdk.out', ...(certificate ? [`--context=certificate=${certificate}`] : [])], INFRA)
  if (connects) run(`Working out the same without ${SITE_HOST}`, 'npx', ['cdk', 'synth', '--quiet', '--output=cdk.out/site'], INFRA)

  // Everything below uses the files made above, so what you say yes to is what goes out.
  const cdk = (what: string, ...args: string[]) => run(what, 'npx', ['cdk', '--app=cdk.out', ...args], INFRA)
  const toApp = ['deploy', APP, '--exclusively', '--require-approval=never']
  // For a stack that is there, AWS itself says what it would replace. For a new one that would make an empty
  // stack before you said yes. The API's can need something the database's stack doesn't give out yet, and
  // then CDK compares the files instead.
  const lost = [...showChanges(DATA, hasData ? 'change-set' : 'template'), ...showChanges(APP, hasApp ? 'auto' : 'template')]
  if (!hasDomain) showChanges(DOMAIN, 'template')
  const precious = lost.filter((line) => PRECIOUS.some((type) => line.includes(` ${type} `)))
  if (precious.length) console.log(`\nTHIS CAN LOSE STUDENT DATA, ACCOUNTS OR A KEY:\n${precious.join('\n')}`)
  if (copies) console.log(`\n${copies}`)
  if (mode === '--plan') {
    await showNextStep(before)
    console.log(`\nNothing was changed. ${isSetUp ? `To put this live: ${AS_YOU}npm run release` : setUpFirst}`)
    return
  }
  if (mode === '--yes') {
    if (precious.length) throw new Stop('--yes never does that, so nothing was changed. If it is meant, run npm run release and answer the question.')
  } else await sayYes()

  cdk('Deploying the database and accounts', 'deploy', DATA, '--exclusively', '--require-approval=never')
  const data = outputsOf(DATA)
  run('Updating the database tables', 'npm', ['run', 'db:live'], ROOT, {
    DB_NAME: data.DatabaseName,
    DB_CLUSTER_ARN: data.ClusterArn,
    DB_SECRET_ARN: data.SecretArn,
  })
  // The first time without our own address, so that trouble with API Gateway can't undo the release of the site.
  if (connects) run('Deploying the API and the site', 'npx', ['cdk', '--app=cdk.out/site', ...toApp], INFRA)
  else cdk('Deploying the API and the site', ...toApp)
  let app = outputsOf(APP)

  console.log('\n== Checking the live site')
  checkSignUp()
  await checkAddress(app.SiteUrl, data.ClientId)
  if (connects) {
    console.log(`\nThe site is live at ${app.SiteUrl}, and stays so if the next step fails.`)
    cdk(`Connecting ${SITE_HOST}`, ...toApp)
    app = outputsOf(APP)
  }
  if (MOVED) {
    await check('A page at the old address leads to the new one', `${app.FunctionUrl}/forum?q=a`, {}, (reply) =>
      reply.status === 302 && reply.headers.get('location') === `${app.DomainUrl}/forum?q=a`, openPage)
    await check('The API still answers tabs that are open at the old address', `${app.FunctionUrl}/api/health`, {}, (_reply, text) => text === '{"ok":true}')
  } else if (app.DomainUrl && (await answers(app.DomainUrl))) {
    console.log(`\n== Checking ${app.DomainUrl}`)
    await checkAddress(app.DomainUrl, data.ClientId)
  }
  if (!hasDomain) {
    // CDK would wait for the certificate, and so for the record. This only starts it.
    cdk('Preparing the certificate', 'deploy', DOMAIN, '--exclusively', '--require-approval=never',
      '--method=prepare-change-set', '--change-set-name=internapp-certificate')
    run('Asking for the certificate', 'aws', ['cloudformation', 'execute-change-set', `--stack-name=${DOMAIN}`, '--change-set-name=internapp-certificate'])
  }
  await showNextStep(app)
  console.log(`\nIt is live at ${app.SiteUrl}`)
})
