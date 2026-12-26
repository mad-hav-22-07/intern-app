// Four testers use every feature in a real Chrome: npm run test:features
// To run some of them: npm run test:features -- forum friends
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { Browser } from 'playwright-core'
import { indiaDay } from '../../api/src/day'
import { explain } from './check'
import { openClaude } from './claude'
import { features } from './features'
import { buildSite, makeDatabase, startServers } from './servers'
import { openChrome, windows, type Feature } from './visit'

const AT_ONCE = 5
const PICTURES = resolve('tester-pictures')

const NOT_CHECKED = [
  'SQL, and coding in any language except JavaScript and Python. Their pages open, but the code runs on a public server we leave alone.',
  'Real emails and AWS. The assistant, the feedback on cases and the interviewer answer from a stand-in for Claude: npm run try:assistant, try:feedback and try:interviews ask the real one.',
  'The live contest lists and company logos. Other sites are blocked here.',
]

const seconds = (since: number) => `${Math.round((Date.now() - since) / 1000)} s`

/** Runs one feature on its own servers, and returns what to print. */
async function runFeature(browser: Browser, folder: string, feature: Feature) {
  const lines: string[] = []
  let passed = 0
  let failed = false
  const slug = feature.name.toLowerCase().replace(/[^a-z]+/g, '-')
  const servers = await startServers(folder, slug)
  const { pages, noCrash, ...open } = windows(browser, servers)

  async function check(what: string, work: () => Promise<void>, logs?: string) {
    try {
      await work()
      noCrash(logs)
      passed++
      lines.push(`  ${what} ... works`)
    } catch (error) {
      failed = true
      const { expected, saw, page: blamed } = explain(error)
      lines.push(`  ${what} ... FAILED`)
      if (expected) lines.push(`      Expected: ${expected}`)
      lines.push(`      Seen:     ${saw}`)
      const shown = blamed ? pages.filter(({ page }) => page === blamed) : pages
      for (const { who, page } of shown) {
        const picture = join(PICTURES, `${slug}-${who}.png`)
        const taken = await page.screenshot({ path: picture }).then(() => true, () => false)
        if (taken) lines.push(`      Picture:  ${picture}`)
      }
      lines.push(`      The rest of ${feature.name} was skipped.`)
      throw error
    }
  }

  try {
    await feature.run({ ...open, check, db: servers.db, api: servers.api })
  } catch (error) {
    // A failed check is already in the lines. Anything else broke between two checks.
    if (!failed) await check('Getting ready for the next check', () => Promise.reject(error)).catch(() => undefined)
  } finally {
    await Promise.allSettled(pages.map(({ page }) => page.context().close()))
    await servers.close()
  }
  return { lines, passed, failed }
}

async function main(folder: string, wanted: string[]): Promise<boolean> {
  const chosen = features.filter(
    (f) => !wanted.length || wanted.some((w) => f.name.toLowerCase().includes(w.toLowerCase())),
  )
  if (!chosen.length) throw new Error(`No feature is called that. There are: ${features.map((f) => f.name).join(', ')}.`)

  const begun = Date.now()
  const day = indiaDay()
  browser = await openChrome()
  console.log('Building the site and adding the testers.')
  await rm(PICTURES, { recursive: true, force: true })
  await mkdir(PICTURES, { recursive: true })
  await buildSite(folder)
  await makeDatabase(folder)
  // Each API reads these when it starts. The process ends with the last check, and this with it.
  Object.assign(process.env, await openClaude())

  const waiting = [...chosen]
  let passed = 0
  const failed: string[] = []
  const worker = async () => {
    for (let feature = waiting.shift(); feature && !interrupted; feature = waiting.shift()) {
      const started = Date.now()
      const result = await runFeature(browser!, folder, feature)
      if (interrupted) return
      console.log(`\n${feature.name} (${seconds(started)})\n${result.lines.join('\n')}`)
      passed += result.passed
      if (result.failed) failed.push(feature.name)
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, worker))
  if (interrupted) return false

  console.log(`\nNot checked:\n${NOT_CHECKED.map((line) => `  ${line}`).join('\n')}`)
  if (!failed.length) {
    await rm(PICTURES, { recursive: true, force: true })
    console.log(`\nAll ${passed} checks worked, in ${seconds(begun)}.`)
    return true
  }
  console.log(`\n${passed} checks worked and ${failed.length} failed, in ${seconds(begun)}: ${failed.join(', ')}.`)
  if (indiaDay() !== day) console.log('The day changed in India while this ran, which moves streaks. Run it again.')
  return false
}

let browser: Browser | undefined
let interrupted = false
const interrupt = () => {
  interrupted = true
  // Every open feature then fails at its next step and closes its own servers.
  void browser?.close()
}
process.on('SIGINT', interrupt)
process.on('SIGTERM', interrupt)

const folder = await mkdtemp(join(tmpdir(), 'internapp-testers-'))
let worked = false
try {
  worked = await main(folder, process.argv.slice(2))
} catch (error) {
  if (!interrupted) console.error(`\nThe testers couldn’t start or finish.\n  ${(error as Error).message}`)
}
await browser?.close()
// Windows keeps a file locked for a moment after its server closes.
await rm(folder, { recursive: true, force: true, maxRetries: 10 }).catch(() => undefined)
if (interrupted) console.log('Stopped.')
process.exit(worked && !interrupted ? 0 : 1)
