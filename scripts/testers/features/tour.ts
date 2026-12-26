import type { Page } from 'playwright-core'
import { INTERVIEWS_OPEN } from '@shared/interviewsOpen'
import { gone, Mismatch, same, shows } from '../check'
import type { Feature } from '../visit'

/** Joins when she signs in, so nobody has shown her the tour. */
const NEW_STUDENT = 'dev.zz24b106'

const STEPS = [
  'You’re preparing for Consulting',
  'Study material and Question bank',
  INTERVIEWS_OPEN ? 'Practice and Mock interviews' : 'Practice',
  'Mock exams and My attempts',
  'Blue Book and Competitions',
  'Assistant',
  'Forum and Friends',
  'Your streak and daily goal',
]

/** The box must be inside the window, and beside what it points at. */
async function pointsAt(page: Page, step: string) {
  const { width, height } = page.viewportSize()!
  const box = (await page.locator('dialog > div').boundingBox())!
  // The first path dims the page.
  const paths = (await page.locator('dialog path').all()).slice(1)
  same(paths.length > 0, true, `something outlined for "${step}":`)
  const outlines = await Promise.all(paths.map(async (path) => (await path.boundingBox())!))
  for (const { x, y, width: w, height: h } of [box, ...outlines]) {
    if (x < 0 || y < 0 || x + w > width || y + h > height) throw new Mismatch(`"${step}" inside the window`, 'part of it is outside', page)
  }
  for (const { x, y, width: w, height: h } of outlines) {
    const apart = x + w <= box.x || y + h <= box.y || x >= box.x + box.width || y >= box.y + box.height
    if (!apart) throw new Mismatch(`"${step}" beside what it points at`, 'it covers it', page)
  }
}

export const tour: Feature = {
  name: 'Tour and site guide',
  async run({ check, open, openSignedOut }) {
    const page = await openSignedOut()
    const box = page.getByRole('dialog')
    const heading = page.getByRole('heading')
    const takeTheTour = async () => {
      await page.getByRole('button', { name: /^Account: / }).click()
      await page.getByRole('button', { name: 'Take the tour' }).click()
    }

    await check('Farah, a new student, opens a link to the forum, and no tour opens over it', async () => {
      await page.goto('/login')
      await page.evaluate((login) => localStorage.setItem('ipd.login.v1', login), NEW_STUDENT)
      await page.goto('/forum')
      await shows(heading, 'Forum')
      same(await box.count(), 0, 'dialogs:')
    })
    await check('On Home she is asked for her roles first, and choosing one starts the tour with that role in it', async () => {
      await page.goto('/')
      await shows(heading, 'Which roles are you preparing for?')
      same(await box.count(), 0, 'dialogs:')
      await page.getByRole('checkbox', { name: 'Consulting' }).click()
      await page.getByRole('button', { name: 'Save and continue' }).click()
      await shows(box, `${STEPS[0]} 1 of 8`)
    })
    for (const height of [800, 720, 640]) {
      await check(`In a window ${height} high every step is in sight, beside what it points at`, async () => {
        await page.setViewportSize({ width: 1280, height })
        for (const [i, step] of STEPS.entries()) {
          await shows(box, `${step} ${i + 1} of 8`)
          await pointsAt(page, step)
          await page.keyboard.press('ArrowRight')
        }
        for (const _ of STEPS) await page.keyboard.press('ArrowLeft')
        await shows(box, '1 of 8')
      })
    }
    await check('Enter goes on, Back goes back, and Tab never reaches the page behind', async () => {
      await page.keyboard.press('Enter')
      await shows(box, '2 of 8')
      await box.getByRole('button', { name: 'Back' }).click()
      await shows(box, '1 of 8')
      for (let i = 0; i < 6; i++) {
        await page.keyboard.press('Tab')
        same(await page.locator('aside :focus, main :focus').count(), 0, 'focus behind the tour:')
      }
    })
    await check('She skips it, and it does not come back after a reload', async () => {
      await box.getByRole('button', { name: 'Skip' }).click()
      await gone(box, 'tour')
      await page.reload()
      await page.getByRole('link', { name: 'Answer today’s question' }).waitFor()
      same(await box.count(), 0, 'dialogs:')
    })
    await check('She starts it again from the account menu, Escape closes it, and focus is back on that menu', async () => {
      await takeTheTour()
      await shows(box, '1 of 8')
      await page.keyboard.press('Escape')
      await gone(box, 'tour')
      await shows(page.locator('button:focus'), 'ZZ24B106')
    })
    await check('The last step opens the site guide, and every link in it opens a page', async () => {
      await takeTheTour()
      for (const _ of STEPS) await page.keyboard.press('ArrowRight')
      await shows(box.locator('button:focus'), 'Done')
      await box.getByRole('link', { name: 'Open the site guide' }).click()
      await shows(heading, 'Site guide')
      await gone(box, 'tour')
      const links = page.getByRole('main').getByRole('link')
      same(await links.count(), INTERVIEWS_OPEN ? 14 : 13, 'links:')
      const addresses = await Promise.all((await links.all()).map((link) => link.getAttribute('href')))
      for (const address of addresses) {
        await page.goto(address!)
        // The page for a wrong address has no title.
        await page.getByRole('heading', { level: 1 }).waitFor()
      }
    })
    await check('Asha, who has seen it, goes straight to Home', async () => {
      const asha = await open('asha')
      await asha.go('/')
      await asha.page.getByRole('link', { name: 'Answer today’s question' }).waitFor()
      same(await asha.page.getByRole('dialog').count(), 0, 'dialogs:')
    })
  },
}
