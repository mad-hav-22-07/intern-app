// Tries the live site with four test accounts, then removes them: npm run test:live -- <site address>
// The same against this laptop, without AWS or any other site: npm run test:live -- rehearse
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { Browser } from 'playwright-core'
import { liveDb } from '../../api/src/config'
import type { Db } from '../../api/src/db/client'
import { indiaDay } from '../../api/src/day'
import { checkCaller, stackOutputs, Stop } from '../../infra/aws'
import { REGION, SITE_HOST } from '../../infra/settings'
import { INTERVIEWS_OPEN } from '../../shared/interviewsOpen'
import { explain } from '../testers/check'
import { challengeStart } from '../testers/features/challengeStart'
import { closedInterviews } from '../testers/features/closedInterviews'
import { forum } from '../testers/features/forum'
import { mockExam } from '../testers/features/mockExam'
import { privacy } from '../testers/features/privacy'
import { TESTERS, type TesterName } from '../testers/people'
import { openChrome } from '../testers/visit'
import { cognitoAccounts, newPassword, type Accounts } from './accounts'
import { liveWindows, type Site } from './browser'
import * as checks from './checks'
import { openRecord, removeAll, TESTER } from './removal'

const PICTURES = resolve('tester-pictures')
const NAMES = Object.keys(TESTERS) as TesterName[]
const USAGE = `Give the address of the live site: npm run test:live -- https://${SITE_HOST}
To try this on your laptop first, without AWS: npm run test:live -- rehearse`

type World = { site: Site; accounts: Accounts; openDb: () => Promise<Db>; recordFile: string; isLive: boolean }

let browser: Browser | undefined
let interrupted = false
const interrupt = () => {
  console.log(interrupted ? 'Still removing the test accounts. Please wait.' : '\nStopping. First the test accounts have to go.')
  interrupted = true
  void browser?.close()
}
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(signal, interrupt)

const inSeconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`
const percentile = (sorted: number[], part: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * part))]

function liveWorld(address: string): World {
  // Keys in the environment would win over the profile, and could belong to anyone.
  for (const name of ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_SESSION_TOKEN']) delete process.env[name]
  Object.assign(process.env, { AWS_PROFILE: 'internapp' })
  checkCaller()
  Object.assign(process.env, { AWS_REGION: REGION })
  const [data, app] = [stackOutputs('internapp-data'), stackOutputs('internapp-app')]
  if (!data || !app) throw new Stop('The site isn’t on AWS yet. Run npm run release first.')
  const url = new URL(address).origin
  // `DomainUrl` is there before the site has moved to it, which is when this has to pass on it.
  if (![app.SiteUrl, app.DomainUrl].includes(url)) {
    throw new Stop(`Our live site is ${app.SiteUrl}, not ${url}. Run this again with that address.`)
  }
  return {
    site: { url },
    accounts: cognitoAccounts(data.UserPoolId),
    openDb: () => liveDb({ DB_NAME: data.DatabaseName, DB_CLUSTER_ARN: data.ClusterArn, DB_SECRET_ARN: data.SecretArn }),
    recordFile: resolve('.data/live-testers.json'),
    isLive: true,
  }
}

async function tryEverything({ site, accounts, openDb, recordFile, isLive }: World): Promise<boolean> {
  const begun = Date.now()
  const day = indiaDay()
  const db = await openDb()
  const record = openRecord(recordFile)
  if (record.entries().length) {
    const { lines, done } = await removeAll(record, accounts, db)
    console.log(`Removing what an earlier run left behind\n${lines.join('\n')}\n`)
    if (!done) throw new Stop('That has to be gone before new test accounts can be made.')
  }
  browser = await openChrome()
  await rm(PICTURES, { recursive: true, force: true })
  await mkdir(PICTURES, { recursive: true })

  const passwords = Object.fromEntries(NAMES.map((who) => [who, newPassword()])) as Record<TesterName, string>
  const ids = {} as Record<TesterName, string>
  const windows = liveWindows(browser, site, passwords)
  const first: checks.LiveVisit['first'] = {}
  let passed = 0
  const failed: string[] = []
  const skipped: string[] = []

  /** Runs one group of checks, prints it, and says whether all of them worked. */
  async function run(name: string, work: (visit: checks.LiveVisit) => Promise<void>): Promise<boolean> {
    if (interrupted) return false
    const started = Date.now()
    const lines: string[] = []
    const { pages, noCrash, ...open } = windows.group()
    let broken = false

    async function check(what: string, action: () => Promise<string | void>) {
      try {
        const note = await action()
        noCrash()
        passed++
        lines.push(`  ${what} ... works${note ? ` (${note})` : ''}`)
      } catch (error) {
        broken = true
        const { expected, saw, page: blamed } = explain(error)
        lines.push(`  ${what} ... FAILED`)
        if (expected) lines.push(`      Expected: ${windows.hide(expected)}`)
        lines.push(`      Seen:     ${windows.hide(saw)}`)
        for (const [i, { who, page }] of pages.entries()) {
          if (blamed && page !== blamed) continue
          const picture = join(PICTURES, `${name.toLowerCase().replace(/[^a-z]+/g, '-')}-${i + 1}-${who}.png`)
          const taken = await page.screenshot({ path: picture }).then(() => true, () => false)
          if (taken) lines.push(`      Picture:  ${picture}`)
        }
        lines.push(`      The rest of ${name} was skipped.`)
        throw error
      }
    }

    try {
      await work({ ...open, check, db, api: site.url, site: site.url, loginOf: windows.loginOf, ids, isLive, remember: record.add, first })
    } catch (error) {
      if (!broken) await check('Getting ready for the next check', () => Promise.reject(error)).catch(() => undefined)
    } finally {
      await Promise.allSettled(pages.map(({ page }) => page.context().close()))
    }
    if (interrupted) return false
    console.log(`\n${name} (${inSeconds(Date.now() - started)})\n${lines.join('\n')}`)
    if (broken) failed.push(name)
    return !broken
  }

  function skip(name: string) {
    if (interrupted) return
    console.log(`\n${name} was not tried, because it needs what failed above.`)
    skipped.push(name)
  }

  async function everyCheck() {
    if (!(await run('Reaching the site', checks.reaching))) return skip('Everything else')
    console.log('\nMaking four test accounts.')
    // All of them end before anything is removed, or one could appear afterwards.
    const made = await Promise.allSettled(
      NAMES.map(async (who) => {
        const username = `${TESTER}${randomUUID()}`
        record.add(username)
        const { roll, name } = TESTERS[who]
        ids[who] = await accounts.create(username, { email: `${roll}@smail.iitm.ac.in`, name }, passwords[who])
        record.setId(username, ids[who])
      }),
    )
    for (const one of made) if (one.status === 'rejected') throw one.reason
    if (!(await run('Signing in', checks.signingIn))) return skip('Everything else')
    // None of these counts toward Asha's or Chitra's day, which the forum checks look at.
    await Promise.all([
      run('Sign-up', checks.signUpForm),
      run(mockExam.name, mockExam.run),
      run('Blue Book', checks.blueBook),
      run('Assistant', checks.assistant),
      run('Competitions', checks.competitions),
      run('Coding problems', checks.judge),
      ...(INTERVIEWS_OPEN ? [] : [run(closedInterviews.name, closedInterviews.run)]),
    ])
    const inTurn = async () => {
      await run(forum.name, forum.run)
      await run('Saving progress', checks.saving)
      if (await run('Friends', checks.friends)) {
        await run(privacy.name, privacy.run)
        await run(challengeStart.name, challengeStart.run)
      } else {
        skip(privacy.name)
        skip(challengeStart.name)
      }
    }
    await Promise.all([inTurn(), run('Admin', checks.admin)])
  }

  let stopped: unknown
  await everyCheck().catch((error) => (stopped = error))
  await browser.close()
  console.log('\nRemoving what this made')
  const removal = await removeAll(record, accounts, db)
  console.log(removal.lines.join('\n'))
  if (!removal.done) console.log('  Something is left. Run the same command again: it starts by removing it.')
  if (interrupted) return false
  if (stopped) throw stopped

  const { errors, pages } = windows.seen()
  console.log(`\nBrowser console: ${errors ? `${errors} errors` : 'no errors'}, in ${pages} windows.`)
  const times = windows.answers.map(({ ms }) => ms).sort((a, b) => a - b)
  if (first.answer && first.data) {
    console.log(`\nHow fast it was
  First answer from the API: ${inSeconds(first.answer)}
  First page with a student’s data: ${inSeconds(first.data)}. After 30 minutes without visitors this includes waking the database.
  After that: half the ${times.length} answers came within ${percentile(times, 0.5)} ms, and 95% within ${percentile(times, 0.95)} ms.`)
  }
  console.log(`\nNot checked:
  The emailed code. Create an account with your own roll number and enter the code you get.
  TypeScript, and the languages that need the outside service: C++, Java, Go, Rust and C#.
  ${INTERVIEWS_OPEN ? "Claude in a mock interview and its review, and Claude's check of a case. Do one of each by hand." : "Claude's check of a case. Do one by hand."}
  The tour, both students handing in a challenge, and the page of a finished coding round.`)
  if (!isLive) console.log('  AWS and other sites. This was a rehearsal: Cognito, Claude, the logos and the contest lists were stand-ins.')

  if (failed.length || !removal.done) {
    const wrong = removal.done ? failed : [...failed, 'Removing the test accounts']
    console.log(`\n${passed} checks worked, in ${inSeconds(Date.now() - begun)}. Failed: ${wrong.join(', ')}.${skipped.length ? ` Not tried: ${skipped.join(', ')}.` : ''}`)
    if (indiaDay() !== day) console.log('The day changed in India while this ran, which moves streaks. Run it again.')
    return false
  }
  await rm(PICTURES, { recursive: true, force: true })
  console.log(`\nAll ${passed} checks worked, in ${inSeconds(Date.now() - begun)}.`)
  return true
}

async function rehearse(): Promise<boolean> {
  const { openRehearsal } = await import('./standIn')
  const folder = await mkdtemp(join(tmpdir(), 'internapp-rehearsal-'))
  try {
    console.log('Rehearsing on this laptop. Building the site and adding other students.')
    const { site, db, accounts, recordFile, changed, close } = await openRehearsal(folder)
    const worked = await tryEverything({ site, accounts, openDb: async () => db, recordFile, isLive: false })
    const tables = await changed()
    console.log(tables.length ? `Rows that aren’t the testers' CHANGED in: ${tables.join(', ')}` : 'Every other student’s rows are exactly as they were.')
    await close()
    return worked && !tables.length
  } finally {
    await rm(folder, { recursive: true, force: true, maxRetries: 10 }).catch(() => undefined)
  }
}

let worked = false
try {
  const [target, ...rest] = process.argv.slice(2)
  if (rest.length || !target || !(target === 'rehearse' || /^https:\/\//.test(target))) throw new Stop(USAGE)
  worked = target === 'rehearse' ? await rehearse() : await tryEverything(liveWorld(target))
} catch (error) {
  if (!interrupted) console.error(`\nStopped. ${(error as Error).message}`)
}
await browser?.close()
if (interrupted) console.log('Stopped.')
process.exit(worked && !interrupted ? 0 : 1)
