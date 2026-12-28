/*
 * Opens every link in the question bank, trackers, resources, competitions, and write-ups and guides.
 * Run: npm run check:links, or for one of those: npm run check:links write-up
 */
import { lookup } from 'node:dns/promises'
import { readFileSync } from 'node:fs'
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net'
import { STUDY_TRACKS } from '../src/data/quant'
import { QUESTION_BANK } from '../src/data/questionBank'
import { COMMON_SECTION, RESUME_SECTION, ROLES } from '../src/data/roles'
import { WRITE_UPS } from '../src/data/writeUps'

const AT_ONCE = 6
const TIMEOUT_MS = 25_000
const PAUSE_MS = 400
/** A site with more links than this shows one of them. */
const LISTED = 10

// Node gives up on a connection after 250 ms by default, which is too short for slow sites.
setDefaultAutoSelectFamilyAttemptTimeout(5_000)

const competitions: { title: string; url: string }[] = JSON.parse(
  readFileSync(new URL('../api/data/competitions.json', import.meta.url), 'utf8'),
)
const resources = [...ROLES.flatMap((r) => r.sections), RESUME_SECTION, COMMON_SECTION].flatMap((s) => s.resources)

const [only = ''] = process.argv.slice(2)
const places = new Map<string, string>()
const add = (where: string, link?: string) => {
  if (!link?.startsWith('http') || !where.startsWith(only)) return
  // Two parts of one page, such as page 4 and page 7 of a PDF, are one download.
  const [url] = link.split('#')
  places.set(url, places.has(url) ? `${places.get(url)}; ${where}` : where)
}
for (const q of QUESTION_BANK) add(`question ${q.id}`, q.url)
for (const t of STUDY_TRACKS) {
  for (const r of t.links) add(`tracker ${t.id}`, r.url)
  for (const i of t.groups.flatMap((g) => g.items)) add(`tracker ${t.id}`, i.url)
}
for (const r of resources) add(`resource ${r.id}`, r.url)
for (const c of competitions) add(`competition "${c.title}"`, c.url)
for (const w of WRITE_UPS) add(`write-up "${w.title}"`, w.url)
if (!places.size) throw new Error(`No link is listed under "${only}". Try question, tracker, resource, competition or write-up.`)

type Result = { url: string; status: 'ok' | 'moved' | 'broken' | 'unknown'; detail: string }

/** Two addresses of one page: with or without https, www, or a slash at the end. */
const samePage = (a: string, b: string) => {
  const [from, to] = [a, b].map((url) => {
    const { host, pathname, search } = new URL(url)
    return `${host.replace(/^www\./, '')}${decodeURI(pathname).replace(/\/$/, '')}${search}`.toLowerCase()
  })
  return from === to
}

/** Without a connection no site's name is found, and every link would look broken. */
async function stopIfOffline() {
  if (await lookup('github.com').catch(() => null)) return
  console.error('\nThis computer lost its connection, so the check stopped. Connect, then run it again.')
  process.exit(1)
}

async function check(url: string, again = true): Promise<Result> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        'user-agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36',
      },
    })
    // Some sites answer 200 and only say in the title that the page is gone.
    const html = res.headers.get('content-type')?.includes('text/html') ? await res.text() : ''
    if (!res.bodyUsed) await res.body?.cancel()
    const title = /<title[^>]*>([^<]*)/i.exec(html)?.[1].trim() ?? ''
    if (/\b404\b|not found/i.test(title)) return { url, status: 'broken', detail: `says "${title}"` }
    if (res.ok) return samePage(url, res.url) ? { url, status: 'ok', detail: '' } : { url, status: 'moved', detail: res.url }
    // These mean the page is there but won't talk to a script, or is down for the moment.
    const blocked = [401, 402, 403, 405, 429, 999].includes(res.status) || res.status >= 500
    return { url, status: blocked ? 'unknown' : 'broken', detail: String(res.status) }
  } catch (error) {
    const { name, message, cause } = error as Error & { cause?: { code?: string } }
    const code = cause?.code ?? (name === 'TimeoutError' ? 'timed out' : message)
    if (code === 'ENOTFOUND') await stopIfOffline()
    if (again) return check(url, false)
    return { url, status: code === 'ENOTFOUND' ? 'broken' : 'unknown', detail: code }
  }
}

// One queue per site, so no site gets several requests at once.
const sites = [...Map.groupBy(places.keys(), (url) => new URL(url).host).values()].sort((a, b) => b.length - a.length)
const results: Result[] = []
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    for (let urls = sites.shift(); urls; urls = sites.shift()) {
      for (const url of urls) {
        results.push(await check(url))
        await new Promise((done) => setTimeout(done, PAUSE_MS))
      }
    }
  }),
)

const broken = results.filter((r) => r.status === 'broken')
if (broken.length) console.log(`\nBroken (${broken.length})`)
for (const r of broken) console.log(`  ${r.detail}  ${r.url}  [${places.get(r.url)}]`)

const moved = results.filter((r) => r.status === 'moved')
if (moved.length) console.log(`\nMoved (${moved.length}). Open each, then put the new address in our data:`)
for (const r of moved) console.log(`  ${r.url}\n    -> ${r.detail}  [${places.get(r.url)}]`)

const unknown = Map.groupBy(
  results.filter((r) => r.status === 'unknown'),
  (r) => `${r.detail}  ${new URL(r.url).host}`,
)
if (unknown.size) console.log("\nCouldn't check. Open these in a browser:")
for (const [site, links] of unknown) {
  console.log(`  ${site}, ${links.length} ${links.length === 1 ? 'link' : 'links'}${links.length > LISTED ? ', such as' : ''}`)
  for (const r of links.length > LISTED ? links.slice(0, 1) : links) console.log(`    ${r.url}`)
}

console.log(`\n${results.filter((r) => r.status === 'ok' || r.status === 'moved').length} of ${results.length} links opened.`)
if (broken.length) process.exitCode = 1
