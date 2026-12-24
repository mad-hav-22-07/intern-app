// Puts the whole site live, in the order that never leaves a new API with old tables: npm run release
import { createHash } from 'node:crypto'
import { createInterface } from 'node:readline/promises'
import { setTimeout as wait } from 'node:timers/promises'
import { checkCaller, INFRA, main, read, ROOT, run, stackOutputs, Stop } from './aws'
import { COPIES, REGION } from './settings'

const DATA = 'internapp-data'
const APP = 'internapp-app'

/** AWS refuses to set copies aside if fewer than 100 would be left for everyone else. */
function checkCopies() {
  if (!COPIES || stackOutputs(APP)) return
  const { AccountLimit } = read<{ AccountLimit: { UnreservedConcurrentExecutions: number } }>('lambda', 'get-account-settings')
  const free = AccountLimit.UnreservedConcurrentExecutions
  const needed = COPIES.api + COPIES.signUp + 100
  if (free < needed) {
    throw new Stop(
      `This account lets ${free} more Lambda copies run at once, and ${needed} are needed before AWS will set ours aside. ` +
        'Ask AWS to raise "Concurrent executions" for Lambda, under Service Quotas. The comment in infra/settings.ts explains the other choice.',
    )
  }
}

async function sayYes() {
  const terminal = createInterface({ input: process.stdin, output: process.stdout })
  const answer = await terminal.question('\nRead the changes above. "destroy" or "replace" on a database or user pool means losing data.\nType yes to put this live: ')
  terminal.close()
  if (answer.trim().toLowerCase() !== 'yes') throw new Stop('You didn’t say yes, so nothing was changed.')
}

function outputsOf(stack: string) {
  const outputs = stackOutputs(stack)
  if (!outputs) throw new Stop(`The stack ${stack} isn't there, though deploying it worked. Look at it in CloudFormation.`)
  return outputs
}

/** Tries for a minute, because CloudFront's locations don't all change at once. */
async function check(what: string, url: string, request: RequestInit, isRight: (reply: Response, text: string) => boolean) {
  let seen = ''
  for (let i = 0; i < 12; i++) {
    if (i) await wait(Number(process.env.CHECK_WAIT_MS ?? 5000))
    try {
      const reply = await fetch(url, { ...request, signal: AbortSignal.timeout(50_000) })
      const text = await reply.text()
      if (isRight(reply, text)) return console.log(`  ${what} ... works`)
      seen = `${reply.status} ${text.slice(0, 200)}`
    } catch (error) {
      seen = String(error)
    }
  }
  throw new Stop(`Everything was deployed, but this check failed: ${what}. ${url} answered: ${seen}`)
}

await main(async () => {
  checkCaller()
  if (!stackOutputs('internapp-toolkit')) {
    throw new Stop('This account has no CDK setup of ours yet. Run this once first: npm --prefix infra run bootstrap')
  }
  checkCopies()

  run('Checking the types', 'npm', ['run', 'typecheck'])
  run('Building the API', 'npm', ['run', 'build:api'])
  run('Working out the AWS setup', 'npx', ['cdk', 'synth', '--quiet', '--output=cdk.out'], INFRA)

  // Everything below uses the files made above, so what you say yes to is what goes out.
  const cdk = (what: string, ...args: string[]) => run(what, 'npx', ['cdk', '--app=cdk.out', ...args], INFRA)
  cdk('What would change on AWS', 'diff', DATA, APP)
  await sayYes()

  cdk('Deploying the database and accounts', 'deploy', DATA, '--exclusively', '--require-approval=never')
  const data = outputsOf(DATA)
  run('Updating the database tables', 'npm', ['run', 'db:live'], ROOT, {
    DB_NAME: data.DatabaseName,
    DB_CLUSTER_ARN: data.ClusterArn,
    DB_SECRET_ARN: data.SecretArn,
  })
  cdk('Deploying the API', 'deploy', APP, '--exclusively', '--require-approval=never')
  const app = outputsOf(APP)

  run('Building the site', 'npx', ['vite', 'build'], ROOT, {
    VITE_COGNITO_REGION: REGION,
    VITE_COGNITO_CLIENT_ID: data.ClientId,
    // A laptop's own .env.local must not choose where students' code runs.
    VITE_JUDGE0_URL: '',
  })
  // The page goes last, so it never names a file that isn't there. Old files stay for tabs still open.
  const files = `s3://${app.FilesBucket}`
  run('Publishing the files', 'aws', ['s3', 'sync', 'dist/assets', `${files}/assets`, '--cache-control', 'public, max-age=31536000, immutable'])
  run('Publishing the page', 'aws', ['s3', 'cp', 'dist/index.html', `${files}/index.html`, '--cache-control', 'no-cache'])

  console.log('\n== Checking the live site')
  await check('The API answers', `${app.SiteUrl}/api/health`, {}, (_reply, text) => text === '{"ok":true}')
  await check('/forum opens our page', `${app.SiteUrl}/forum`, {}, (reply, text) =>
    reply.ok && text.includes('id="root"') && reply.headers.has('content-security-policy'))
  const body = '{}'
  await check(
    'A saved change reaches the API, and its error comes back as ours',
    `${app.SiteUrl}/api/forum/posts`,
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
  await check('Nobody can go around CloudFront', `${app.ApiUrl}api/health`, {}, (reply) => reply.status === 403)
  console.log(`\nIt is live at ${app.SiteUrl}`)
})
