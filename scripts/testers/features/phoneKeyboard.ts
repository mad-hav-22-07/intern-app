/// <reference lib="dom" />
import type { Locator, Page } from 'playwright-core'
import type { ForumPost } from '@shared/contracts/forum'
import { INTERVIEWS_OPEN } from '@shared/interviewsOpen'
import { same } from '../check'
import type { Feature } from '../visit'

const IPHONE = { width: 390, height: 844 }
const KEYBOARD = 336
const ROOM = IPHONE.height - KEYBOARD

/** An iPhone's keyboard lies over the page, and only `visualViewport` tells. Chrome has no such keyboard. */
const PRETEND = `(() => {
  const view = new EventTarget()
  let covered = 0
  Object.defineProperties(view, {
    height: { get: () => innerHeight - covered },
    width: { get: () => innerWidth },
    offsetTop: { value: 0 },
    offsetLeft: { value: 0 },
    scale: { value: 1 },
  })
  Object.defineProperty(window, 'visualViewport', { get: () => view })
  window.coverPage = (height) => {
    covered = height
    view.dispatchEvent(new Event('resize'))
  }
})()`

async function placeOf(what: Locator) {
  const { y, height } = (await what.boundingBox())!
  return { top: Math.round(y), bottom: Math.round(y + height) }
}

/** Taps the field, opens the keyboard, and expects the field's first line and the whole button above it. */
async function isClear(page: Page, field: Locator, button: Locator) {
  await field.tap()
  await page.evaluate(`coverPage(${KEYBOARD})`)
  // A scroll to it may still be under way.
  await page.waitForTimeout(400)
  const [typing, pressing] = [await placeOf(field), await placeOf(button)]
  same(typing.top >= 0 && typing.top + 40 <= ROOM, true, `the field, from ${typing.top} px, in the ${ROOM} px above the keyboard:`)
  same(pressing.top >= 0 && pressing.bottom <= ROOM, true, `the button, ${pressing.top} to ${pressing.bottom} px, in the ${ROOM} px above the keyboard:`)
  await page.evaluate('coverPage(0)')
}

export const phoneKeyboard: Feature = {
  name: 'With an iPhone’s keyboard over the page',
  async run({ check, open }) {
    const chitra = await open('chitra', IPHONE)
    const { page } = chitra
    await page.addInitScript(PRETEND)
    const main = page.getByRole('main')
    const button = (name: string) => page.getByRole('button', { name, exact: true })

    await check('She sees “Check my answer” while she writes about a case', async () => {
      await chitra.go('/practice/case/pc-chai-on-campus')
      await isClear(page, page.getByRole('textbox', { name: 'Your answer' }), button('Check my answer'))
    })
    await check('She sees “Comment” while she writes one', async () => {
      const post = (
        await chitra.api('POST', '/forum/posts', {
          title: 'Which round comes first?',
          body: 'Is it the test?',
          topic: 'general',
          flair: 'Discussion',
          isAnonymous: false,
        })
      ).json<ForumPost>()
      await chitra.go(`/forum/${post.id}`)
      await isClear(page, page.getByLabel('Write a comment'), button('Comment'))
    })
    if (INTERVIEWS_OPEN) {
      await check('She sees “Send answer” in an interview', async () => {
        await chitra.go('/mock-interview?role=quant')
        await main.getByRole('link', { name: 'Open Probability round', exact: true }).tap()
        await button('Start interview').tap()
        await isClear(page, page.getByRole('textbox'), button('Send answer'))
      })
      await check('She sees “Next question” in a round with fixed questions', async () => {
        await chitra.go('/mock-interview?role=sde')
        await main.getByRole('link', { name: 'Open DSA round', exact: true }).tap()
        await main.getByRole('link', { name: 'Use the fixed questions', exact: true }).tap()
        await isClear(page, page.getByRole('textbox'), button('Next question'))
      })
    }
    await check('She sees “Send” when she asks the assistant', async () => {
      await chitra.go('/assistant')
      await isClear(page, main.getByRole('textbox'), button('Send'))
    })
  },
}
