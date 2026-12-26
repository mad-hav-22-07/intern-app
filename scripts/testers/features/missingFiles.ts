import { setTimeout as wait } from 'node:timers/promises'
import type { Page, Route } from 'playwright-core'
import type { Thread } from '@shared/contracts/forum'
import { INTERVIEWS_OPEN } from '@shared/interviewsOpen'
import { gone, lacks, Mismatch, PATIENCE_MS, same, shows } from '../check'
import { PHONE, type Feature } from '../visit'

/** What AWS answers when every copy of the function is busy. */
const refuse = (route: Route) =>
  route.fulfill({ status: 429, json: { Reason: 'ConcurrentInvocationLimitExceeded', Type: 'User', message: 'Rate Exceeded.' } })

/** Longer than the site waits before it first tries again. */
const FIRST_TRY_MS = 3000

/** Refuses the first `times` calls for a file. */
async function refuseFile(page: Page, file: string, times = 1) {
  let calls = 0
  await page.route(`**/assets/${file}-*`, (route) => (calls++ < times ? refuse(route) : route.fallback()))
}

/** How often the page was loaded since this was called. */
function countLoads(page: Page) {
  let loads = 0
  page.on('domcontentloaded', () => loads++)
  return () => loads
}

/** Unlike `shows`, this waits on through a reload. */
const opens = (page: Page, title: string) => page.getByRole('heading', { name: title, exact: true }).first().waitFor()

/** The link to Friends also says how many requests wait. */
const linkTo = (page: Page, name: string) => page.getByRole('link', { name: new RegExp(`^${name}`) }).first()

/** With its stylesheet the page is in our own typeface. */
async function hasStyle(page: Page) {
  const font = await page.evaluate<string>('getComputedStyle(document.body).fontFamily')
  if (!font.includes('Anek Latin')) throw new Mismatch('the page in our own typeface', font, page)
}

export const missingFiles: Feature = {
  name: 'Missing files',
  async run({ check, open, openSignedOut }) {
    const asha = await open('asha')
    const { page } = asha
    const main = page.getByRole('main')
    const menu = (name: string) => linkTo(page, name)

    for (const [where, size] of [['a laptop', undefined], ['a phone', PHONE]] as const) {
      await check(`On ${where}, when the main script, the stylesheet or a page's file is refused once, the page opens by itself`, async () => {
        for (const file of ['index', 'Forum']) {
          const bala = await open('bala', size)
          await refuseFile(bala.page, file, file === 'index' ? 2 : 1)
          await bala.go('/forum')
          await opens(bala.page, 'Forum')
          await hasStyle(bala.page)
          await bala.page.context().close()
        }
      })
    }
    await check('The sign-in page opens by itself too', async () => {
      const visitor = await openSignedOut(PHONE)
      await refuseFile(visitor, 'index', 2)
      await visitor.goto('/')
      await opens(visitor, 'Sign in')
    })

    for (const [what, type] of [['main script', 'script'], ['stylesheet', 'stylesheet']]) {
      await check(`When the ${what} never arrives, it reloads twice, then says what to do and stays still`, async () => {
        const visitor = await openSignedOut(PHONE)
        const loads = countLoads(visitor)
        // Asking for it without using it works, so the page has every reason to reload once more.
        await visitor.route('**/assets/index-*', (route) => (route.request().resourceType() === type ? refuse(route) : route.fallback()))
        await visitor.goto('/')
        await visitor.getByText('It will try again by itself').waitFor()
        await visitor.locator('#gave-up').waitFor()
        same(await visitor.locator('body').innerText(), 'The site didn’t load. Wait a minute, then reload the page.', 'the whole page:')
        same(loads(), 3, 'times the page loaded:')
        await wait(FIRST_TRY_MS)
        same(loads(), 3, 'times the page loaded a while later:')
        await visitor.unroute('**/assets/index-*')
        await visitor.getByRole('link', { name: 'reload the page' }).tap()
        await opens(visitor, 'Sign in')
      })
    }

    await check("Asha's page was open during a release, so the forum's file is gone. The new forum opens by itself", async () => {
      await asha.go('/')
      const loads = countLoads(page)
      await page.route('**/assets/Forum-*', (route) => (loads() ? route.fallback() : route.fulfill({ status: 404, body: 'No such file.' })))
      await menu('Forum').click()
      await opens(page, 'Forum')
      same(loads(), 1, 'reloads:')
      await page.unrouteAll()
    })
    await check("When a page's file never arrives, it reloads twice, then says what to do and stays still", async () => {
      await asha.go('/')
      const loads = countLoads(page)
      await refuseFile(page, 'Friends', Infinity)
      await menu('Friends').click()
      await main.getByText('Wait a minute, then reload.').waitFor()
      same(loads(), 2, 'reloads:')
      await wait(FIRST_TRY_MS)
      same(loads(), 2, 'reloads a while later:')
      const laptop = page.viewportSize()!
      await page.setViewportSize(PHONE)
      const said = (await main.getByText('Wait a minute, then reload.').boundingBox())!
      same(said.x + said.width <= PHONE.width, true, 'the sentence fits on a phone:')
      await page.setViewportSize(laptop)
      await page.unrouteAll()
      await page.getByRole('button', { name: 'Reload', exact: true }).click()
      await opens(page, 'Friends')
    })
    await check('She moves on while it waits, and what she writes there is not lost to a reload', async () => {
      await asha.go('/')
      const loads = countLoads(page)
      await refuseFile(page, 'Friends', Infinity)
      const refused = page.waitForResponse(/Friends-/)
      await menu('Friends').click()
      await refused
      // React shows it up to 0.3 s later. Then the site waits at least 0.5 s.
      await wait(500)
      await menu('Assistant').click()
      await page.getByRole('textbox').fill('Half a question')
      await wait(FIRST_TRY_MS)
      same([loads(), await page.getByRole('textbox').inputValue()], [0, 'Half a question'], 'reloads, and her question:')
      await page.unrouteAll()
    })
    await check('A tick that is still being saved goes through before the page reloads', async () => {
      await asha.go('/questions')
      const events: string[] = []
      page.on('domcontentloaded', () => events.push('reloaded'))
      await page.route('**/api/me/items', async (route) => {
        const reply = await route.fetch()
        await wait(FIRST_TRY_MS)
        events.push('saved')
        await route.fulfill({ response: reply })
      })
      // One of the two pages that fill the window.
      await refuseFile(page, 'PracticeProblem')
      await main.getByRole('checkbox', { name: /^Done: / }).first().check()
      await page.evaluate("history.pushState(null, '', '/practice/cp-pair-sum'); dispatchEvent(new PopStateEvent('popstate'))")
      await opens(page, 'Pair Sum')
      same(events, ['saved', 'reloaded'], 'what happened:')
      await page.unrouteAll()
    })
    await check('A vote that a busy server refused still counts when the next page has to reload', async () => {
      const post = { topic: 'general', flair: 'Question', title: 'Which slot for Quant?', body: 'Any advice?', isAnonymous: false }
      const { id } = (await asha.api('POST', '/forum/posts', post)).json<{ id: string }>()
      const bala = await open('bala')
      await bala.go(`/forum/${id}`)
      // The vote is sent again after 1.75 s, and the page would reload after 1 s.
      await bala.page.evaluate('Math.random = () => 0.5')
      let votes = 0
      await bala.page.route('**/api/forum/votes', (route) => (votes++ ? route.fallback() : refuse(route)))
      await refuseFile(bala.page, 'Friends')
      await bala.page.getByRole('button', { name: 'Upvote' }).first().click()
      await linkTo(bala.page, 'Friends').click()
      await opens(bala.page, 'Friends')
      const { score } = (await asha.api('GET', `/forum/posts/${id}`)).json<Thread>().post
      same(score, 1, 'score of the post:')
    })
    await check(`A reply from ${INTERVIEWS_OPEN ? 'the interviewer or ' : ''}the assistant arrives before the page reloads, and the chat is still there`, async () => {
      const again = await open('asha')
      const its = again.page
      const press = (name: string) => its.getByRole('button', { name, exact: true }).click()
      const go = (name: string) => linkTo(its, name).click()
      /** Holds the next reply back until the site would have reloaded, and leaves for a page whose file is refused. */
      const leaveDuring = async (path: string, send: () => Promise<void>, next: string) => {
        const loads = countLoads(its)
        await its.route(path, async (route) => (await wait(FIRST_TRY_MS), route.fallback()), { times: 1 })
        await refuseFile(its, next)
        const asked = its.waitForRequest(path)
        await send()
        await asked
        await go(next)
        await opens(its, next)
        same(loads(), 1, 'reloads:')
        await its.unrouteAll()
      }

      if (INTERVIEWS_OPEN) {
        await again.go('/mock-interview?role=quant')
        await go('Open Probability round')
        await press('Start interview')
        await its.getByRole('textbox').fill('I would say that it takes 4 flips')
        await leaveDuring('**/api/interviews/*/turns', () => press('Send answer'), 'Friends')
        await go('Mock interviews')
        await go('Continue Probability round')
        await shows(its.getByRole('main'), 'Question 1 of 3, follow-up')
        same(await its.getByRole('textbox').inputValue(), '', 'the box is')
      }

      await again.go('/assistant?role=quant')
      await its.getByRole('textbox').fill('What are the rounds at Optiver?')
      await leaveDuring('**/api/assistant', () => press('Send'), 'Competitions')
      await go('Assistant')
      await shows(its.getByRole('log'), 'Practise the first one against the clock.')
      await its.reload()
      await its.getByRole('list', { name: 'Questions to start with' }).waitFor()
    })
    await check('A refused part of Home or Friends is asked for again without a reload, and has a retry if it never comes', async () => {
      const bala = await open('bala')
      const its = bala.page
      const part = its.getByRole('main')
      const loads = countLoads(its)
      await refuseFile(its, 'quant')
      await bala.go('/')
      await part.getByRole('heading', { name: 'Start here' }).waitFor()
      await its.unrouteAll()

      for (const [file, path, said] of [
        ['quant', '/', 'The study material didn’t load.'],
        ['quant', '/material', 'Your progress didn’t load.'],
        ['quant', '/profile', 'Your progress didn’t load.'],
        ['watchChallenges', '/friends?tab=challenges', 'Your challenges didn’t load.'],
      ]) {
        await refuseFile(its, file, Infinity)
        await bala.go(path)
        const alert = part.getByRole('alert').filter({ hasText: said })
        await alert.waitFor({ timeout: 2 * PATIENCE_MS })
        await its.unrouteAll()
        await alert.getByRole('button', { name: 'Try again' }).click()
        await gone(alert, 'error once the file has come')
        await its.getByRole('main').getByLabel('Loading').waitFor({ state: 'detached' })
      }
      same(loads(), 5, 'times a page loaded:')
    })
    await check('Offline, a page that needs a file says at once that the connection is the reason', async () => {
      await asha.go('/')
      await menu('Competitions').waitFor()
      await page.context().setOffline(true)
      await menu('Competitions').click()
      await main.getByText('You are offline. Check your connection, then reload.').waitFor({ timeout: 2000 })
      await page.context().setOffline(false)
      await page.getByRole('button', { name: 'Reload', exact: true }).click()
      await opens(page, 'Competitions')
    })
    await check('In the middle of a case she opens the tour and its file is refused. The case stays as it was', async () => {
      const chitra = await open('chitra')
      const its = chitra.page
      await chitra.go('/practice/case/pc-chai-on-campus')
      await its.getByRole('textbox').fill('Half an answer')
      const loads = countLoads(its)
      await refuseFile(its, 'TourSteps', Infinity)
      const asked = its.waitForResponse((reply) => reply.url().includes('TourSteps'))
      await its.getByRole('button', { name: /Chitra/ }).click()
      await its.getByRole('button', { name: 'Take the tour' }).click()
      await asked
      await wait(FIRST_TRY_MS)
      await lacks(its.locator('body'), 'This page didn’t load')
      same([loads(), await its.getByRole('textbox').inputValue()], [0, 'Half an answer'], 'reloads, and her answer:')
    })
  },
}
