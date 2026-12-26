import { readFileSync } from 'node:fs'
import type { Page } from 'playwright-core'
import type { AttemptSummary } from '@shared/contracts/attempts'
import type { Company } from '@shared/contracts/bluebook'
import type { ForumPost } from '@shared/contracts/forum'
import type { FriendsOverview } from '@shared/contracts/friends'
import { INTERVIEWS_OPEN } from '@shared/interviewsOpen'
import { gone, Mismatch, same, shows } from '../check'
import { misfits, SIZES } from '../fits'
import { PHONE, type Feature, type Person } from '../visit'

/** Every address in the site's own list of pages, with something real in place of `:postId` and the like. */
async function addresses({ api }: Person): Promise<string[]> {
  const get = async <T>(path: string) => (await api('GET', path)).json<T>()
  const [attempt] = await get<AttemptSummary[]>('/attempts')
  const [post] = await get<ForumPost[]>('/forum/posts')
  const { friends } = await get<FriendsOverview>('/friends')
  const [company] = await get<Company[]>('/bluebook/companies')
  const examples: Record<string, string> = {
    '/practice/:problemId': '/practice/cp-distinct-window',
    '/practice/sql/:problemId': '/practice/sql/sq-popular-branches',
    '/practice/case/:caseId': '/practice/case/pc-chai-on-campus',
    '/study/:trackId': '/study/neetcode-75',
    '/attempts/:id': `/attempts/${attempt.id}`,
    '/blue-book/:companyId': `/blue-book/${company.id}`,
    '/forum/:postId': `/forum/${post.id}`,
    '/friends/:userId': `/friends/${friends[0].id}`,
  }
  const paths = [...readFileSync('src/App.tsx', 'utf8').matchAll(/path="(\/[^"]*)"/g)].map(([, path]) => path)
  same(paths.length > 20, true, 'more than 20 addresses in src/App.tsx:')
  return paths.map((path) => {
    if (path.includes(':') && !examples[path]) throw new Error(`Give ${path} an example in scripts/testers/features/phone.ts.`)
    return examples[path] ?? path
  })
}

const VIEWS = [
  '/practice?role=quant',
  '/friends?tab=leaderboard',
  '/friends?tab=challenges',
  '/blue-book?view=numbers',
  '/blue-book?view=links',
  ...(INTERVIEWS_OPEN ? ['/mock-interview?tab=questions'] : []),
  '/attempts?role=consult',
]
const ADMIN_VIEWS = ['/admin', '/admin?tab=people', '/admin?tab=server', '/admin?tab=competitions']
const SIGNED_OUT = ['/login', '/reset-password']

/** Opens them all before it fails, so that one run names everything there is to mend. */
async function allFit(page: Page, paths: string[]) {
  const wrong: string[] = []
  page.on('response', (reply) => {
    // The page would then show an error, and nothing would be checked.
    if (reply.status() === 429) wrong.push(`${new URL(page.url()).pathname}: the server said to slow down`)
  })
  for (const path of paths) {
    await page.goto(path)
    await page.getByRole('heading', { level: 1 }).waitFor()
    await page.waitForLoadState('networkidle')
    for (const size of SIZES) {
      await page.setViewportSize(size)
      wrong.push(...(await misfits(page)).map((what) => `${path}, ${size.width} wide: ${what}`))
    }
  }
  if (wrong.length) throw new Mismatch('every page to fit the phone', wrong.join('\n                '), page)
}

const STEPS = 8

/** The box and what it points at are inside the window, and neither covers the other. */
async function tourFits(page: Page) {
  const { width, height } = page.viewportSize()!
  for (let step = 1; step <= STEPS; step++) {
    await shows(page.getByRole('dialog'), `${step} of ${STEPS}`)
    const box = (await page.locator('dialog > div').boundingBox())!
    // The first path dims the page.
    const outlines = await Promise.all((await page.locator('dialog path').all()).slice(1).map(async (path) => (await path.boundingBox())!))
    same(outlines.length > 0, true, `something outlined at step ${step}:`)
    for (const { x, y, width: w, height: h } of [box, ...outlines]) {
      if (x < -1 || y < -1 || x + w > width + 1 || y + h > height + 1) throw new Mismatch(`step ${step} inside the window`, 'part of it is outside', page)
    }
    for (const { x, y, width: w, height: h } of outlines) {
      const apart = x + w <= box.x || y + h <= box.y || x >= box.x + box.width || y >= box.y + box.height
      if (!apart) throw new Mismatch(`step ${step} beside what it points at`, 'it covers it', page)
    }
    if (step < STEPS) await page.getByRole('dialog').getByRole('button', { name: 'Next' }).tap()
  }
}

export const phone: Feature = {
  name: 'Phone',
  async run({ check, open, openSignedOut }) {
    const asha = await open('asha', PHONE)
    const { page } = asha
    const menu = page.getByRole('button', { name: /^Menu/ })
    const links = page.locator('#menu nav a')
    const role = page.getByRole('button', { name: /^Preparing for/ })

    await check('On a phone, upright or on its side, and on a tablet, every address fits and everything on it can be pressed with a finger', async () => {
      await allFit(page, [...(await addresses(asha)), ...VIEWS])
      await allFit((await open('divya', PHONE)).page, ADMIN_VIEWS)
      await allFit(await openSignedOut(PHONE), SIGNED_OUT)
    })
    await check('From any page the menu opens every other one in two presses, and shows the role all the while', async () => {
      await page.setViewportSize(PHONE)
      await asha.go('/material?role=sde')
      await menu.tap()
      // The link to Friends also says how many requests wait.
      const names = (await links.allInnerTexts()).map((text) => text.split('\n')[0])
      same(names.length, INTERVIEWS_OPEN ? 12 : 11, 'pages in the menu:')
      same(await misfits(page, '#menu'), [], 'what is wrong with the menu:')
      await menu.tap()
      await gone(page.locator('#menu'), 'menu')
      for (const name of names) {
        await menu.tap()
        await links.filter({ hasText: name }).tap()
        await gone(page.locator('#menu'), 'menu')
        await page.getByRole('heading', { level: 1 }).waitFor()
        await shows(role, 'Preparing for SDE')
      }
    })
    await check('She switches to Quant in the bar, and a topic list becomes one field', async () => {
      await asha.go('/questions')
      await role.tap()
      await page.getByRole('button', { name: 'Quant', exact: true }).tap()
      await shows(role, 'Preparing for Quant')
      const topic = page.getByLabel('Topic', { exact: true })
      const second = await topic.locator('option').nth(1).getAttribute('value')
      await topic.selectOption(second)
      same(new URL(page.url()).searchParams.get('topic'), second, 'the topic in the address:')
      await role.tap()
      await page.getByRole('button', { name: 'SDE', exact: true }).tap()
    })
    await check('In the editor she reads the problem, then writes and runs short code, and loses neither', async () => {
      await asha.go('/practice/cp-pair-sum')
      await shows(page.getByRole('heading', { level: 1 }), 'Pair Sum')
      await page.getByRole('tab', { name: 'Your code' }).tap()
      await page.getByLabel('Language').selectOption('JavaScript')
      await page.getByLabel(/^Code editor/).fill('var twoSum = () => [0, 1]')
      await page.getByRole('button', { name: 'Run', exact: true }).tap()
      await shows(page.getByRole('main'), 'Wrong answer')
      await page.getByRole('tab', { name: 'Problem', exact: true }).tap()
      await page.getByRole('heading', { level: 1 }).waitFor()
      await page.getByRole('tab', { name: 'Your code' }).tap()
      await shows(page.getByRole('main'), 'Wrong answer')
    })
    // Asha is close to the 240 requests a minute that one student may send.
    const bala = await open('bala', PHONE)
    await check('A dialog fits, upright and on its side, with everything in it in reach', async () => {
      for (const [path, name] of [['/friends', 'Challenge a friend'], ['/forum', 'New post']]) {
        for (const size of SIZES) {
          await bala.page.setViewportSize(size)
          await bala.go(path)
          await bala.page.getByRole('button', { name }).tap()
          await bala.page.getByRole('dialog').waitFor()
          same(await misfits(bala.page, '[role="dialog"], dialog[open]'), [], `what is wrong with "${name}", ${size.width} wide:`)
        }
      }
    })
    await check('The tour opens the menu and points at what is in it, upright and with the phone on its side', async () => {
      for (const size of SIZES) {
        await bala.page.setViewportSize(size)
        await bala.go('/guide')
        await bala.page.getByRole('button', { name: 'Take the tour' }).tap()
        await tourFits(bala.page)
        await bala.page.getByRole('dialog').getByRole('button', { name: 'Done' }).tap()
        await gone(bala.page.getByRole('dialog'), 'tour')
        await gone(bala.page.locator('#menu'), 'menu')
      }
    })
  },
}
