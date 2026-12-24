import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import type { BrowserContext, Route } from 'playwright-core'
import { join } from 'node:path'
import { openLocalDb, type Db } from '../../api/src/db/client'
import { DAY_MS } from '../../api/src/limits'
import { loadBluebook } from '../../api/src/modules/bluebook/seed'
import { seedCompetitions } from '../../api/src/modules/competitions/seed'
import { openClaude } from '../testers/claude'
import { buildSite, startServers } from '../testers/servers'
import type { Accounts } from './accounts'
import { addOthers, everyRow } from './others'

/** Settings that could send any part of a rehearsal to AWS or to Claude. */
const NEVER_HERE = /^(AWS_|DB_|COGNITO_|CLAUDE_|ANTHROPIC_)/

/** Accounts in the stand-in for Cognito that `npm run dev` also uses. */
function standInAccounts(api: string, removed: Set<string>): Accounts {
  const ids = new Map<string, string>()
  const call = async <T>(action: string, body: object) => {
    const reply = await fetch(`${api}/api/dev/cognito`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-amz-json-1.1', 'x-amz-target': `AWSCognitoIdentityProviderService.${action}` },
      body: JSON.stringify(body),
    })
    if (!reply.ok) throw new Error(`${action} answered ${await reply.text()}`)
    return (await reply.json()) as T
  }
  return {
    async create(username, { email, name }, password) {
      const { DevCode } = await call<{ DevCode: string }>('SignUp', {
        Username: username,
        Password: password,
        UserAttributes: [{ Name: 'email', Value: email }],
      })
      await call('ConfirmSignUp', { Username: username, ConfirmationCode: DevCode })
      const { AuthenticationResult } = await call<{ AuthenticationResult: { AccessToken: string } }>('InitiateAuth', {
        AuthFlow: 'USER_PASSWORD_AUTH',
        AuthParameters: { USERNAME: username, PASSWORD: password },
      })
      const { AccessToken } = AuthenticationResult
      await call('UpdateUserAttributes', { AccessToken, UserAttributes: [{ Name: 'name', Value: name }] })
      const { sub } = JSON.parse(Buffer.from(AccessToken.split('.')[1], 'base64url').toString())
      ids.set(username, sub)
      return sub
    },
    idOf: async (username) => ids.get(username) ?? null,
    remove: async (username) => void removed.add(username),
  }
}

/** Runs a program the way the public judge would, with what this laptop has. */
function runHere(route: Route) {
  const { language_id, source_code, stdin = '' } = route.request().postDataJSON()
  const [command, args, input] = language_id === 82 ? ['sqlite3', [':memory:'], source_code] : ['python3', ['-c', source_code], stdin]
  return new Promise<void>((resolve) => {
    const child = execFile(command, args, { timeout: 10_000 }, (error, stdout, stderr) => {
      const status = error ? { id: 11, description: 'Runtime Error' } : { id: 3, description: 'Accepted' }
      const json = { stdout, stderr, compile_output: null, message: null, status }
      void route.fulfill({ json, headers: { 'access-control-allow-origin': '*' } }).then(resolve, () => resolve())
    })
    child.stdin!.end(input)
  })
}

const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')

async function outside(context: BrowserContext) {
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
  const start = Math.floor((Date.now() + 3 * DAY_MS) / 1000)
  await context.route(
    (url) => url.hostname !== '127.0.0.1',
    (route) => {
      const { hostname, pathname } = new URL(route.request().url())
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
      if (hostname === 'www.google.com') return route.fulfill({ body: PIXEL, contentType: 'image/png' })
      if (hostname === 'codeforces.com') {
        const round = { id: 4242, name: 'Codeforces Round 4242', phase: 'BEFORE', durationSeconds: 7200, startTimeSeconds: start }
        return route.fulfill({ json: { status: 'OK', result: [round] }, headers })
      }
      if (hostname === 'competeapi.vercel.app') {
        const contest = { title: 'Weekly Contest 999', startTime: start, duration: 5400 }
        return route.fulfill({ json: { data: { topTwoContests: [contest] } }, headers })
      }
      if (hostname === 'ce.judge0.com' && pathname === '/languages') return route.fulfill({ json: [{ id: 82 }, { id: 109 }], headers })
      if (hostname === 'ce.judge0.com') return runHere(route)
      return route.abort()
    },
  )
}

/** The whole site on this laptop, with other students in its database. */
export async function openRehearsal(folder: string) {
  for (const name of Object.keys(process.env)) if (NEVER_HERE.test(name)) delete process.env[name]
  Object.assign(process.env, { AWS_CONFIG_FILE: '/dev/null', AWS_SHARED_CREDENTIALS_FILE: '/dev/null', AWS_EC2_METADATA_DISABLED: 'true' })
  Object.assign(process.env, await openClaude())
  await buildSite(folder)
  const { db, close } = await openLocalDb(join(folder, 'database'))
  await loadBluebook(db)
  await seedCompetitions(db)
  await addOthers(db)
  await close()

  const servers = await startServers(folder, 'rehearsal')
  const before = await everyRow(servers.db)
  const removed = new Set<string>()
  return {
    site: { url: servers.site, outside },
    db: servers.db as Db,
    accounts: standInAccounts(servers.api, removed),
    recordFile: join(folder, `${randomUUID()}.json`),
    /** The tables that aren't exactly as they were, which should be none. */
    async changed() {
      const after = await everyRow(servers.db)
      return Object.keys(before).filter((table) => before[table].join('\n') !== after[table].join('\n'))
    },
    removed,
    apiErrors: servers.apiErrors,
    close: servers.close,
  }
}
