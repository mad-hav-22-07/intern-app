import type { Locator } from 'playwright-core'
import { gone, same, shows } from '../check'
import { misfits } from '../fits'
import { PHONE, type Feature } from '../visit'

/** An Android phone gives its keyboard room by making the page this much shorter. */
const WITH_KEYBOARD = { ...PHONE, height: 440 }
const ON_ITS_SIDE = { width: 740, height: 360 }

const WRONG_SUM = '10,000 x 40% x 1.5 = 8,000 cups'
const ANSWER = `Only students buy tea outside the mess, and I leave the staff out for now.\n${WRONG_SUM}\nSo about 8,000 cups a day.`

/** Whether all of it, or as much as fits, is inside the window. */
async function isInSight(what: Locator) {
  const { height } = what.page().viewportSize()!
  // A scroll to it may still be under way.
  for (let i = 0; i < 20; i++) {
    const box = await what.boundingBox()
    if (box && box.y >= -1 && box.y + Math.min(box.height, 24) <= height) return true
    await what.page().waitForTimeout(100)
  }
  return false
}

export const phoneStudy: Feature = {
  name: 'Studying on a phone',
  async run({ check, open }) {
    const chitra = await open('chitra', PHONE)
    const { page } = chitra
    const main = page.getByRole('main')
    const tab = (name: string) => page.getByRole('tab', { name, exact: true })
    const run = page.getByRole('button', { name: 'Run', exact: true })

    await check('She ticks a question and a tracker item, and both are there after a reload', async () => {
      for (const path of ['/questions?role=sde', '/study/neetcode-75']) {
        await chitra.go(path)
        const box = main.getByRole('checkbox', { name: /^Done: / }).first()
        await chitra.save('/me/items', () => box.tap())
        await page.reload()
        await box.waitFor()
        same(await box.isChecked(), true, `ticked at ${path}:`)
      }
    })
    await check('Nothing in her way when she opens a row in Practice, and she gets back to the list', async () => {
      await chitra.go('/practice?type=code')
      await main.getByRole('link', { name: 'Pair Sum' }).tap()
      await shows(page.getByRole('heading', { level: 1 }), 'Pair Sum')
      await page.getByRole('link', { name: 'Practice', exact: true }).tap()
      await shows(page.getByRole('heading', { level: 1 }), 'Practice')
      await main.getByRole('link', { name: 'Pair Sum' }).tap()
    })
    await check('With the keyboard open she sees the code and Run, and then the result without looking for it', async () => {
      await tab('Your code').tap()
      await page.getByLabel('Language').selectOption('JavaScript')
      const editor = page.getByLabel(/^Code editor/)
      await editor.fill('')
      await editor.tap()
      await page.setViewportSize(WITH_KEYBOARD)
      await page.keyboard.insertText('var twoSum = () => ')
      // What an iPhone types for a straight quote.
      await page.keyboard.insertText('”')
      await page.keyboard.insertText('a')
      await page.keyboard.insertText('”')
      same(await editor.inputValue(), 'var twoSum = () => "a"', 'her code:')
      same(await isInSight(run), true, 'Run is in sight:')
      same(await misfits(page), [], 'what is wrong with the editor:')
      await run.tap()
      await page.setViewportSize(PHONE)
      await shows(main, 'Wrong answer')
      same(await isInSight(main.getByText('Wrong answer').first()), true, 'the result is in sight:')
      same(await misfits(page), [], 'what is wrong with the result:')
    })
    await check('With the phone on its side the code still has room, and her code is still there', async () => {
      await page.setViewportSize(ON_ITS_SIDE)
      same(await misfits(page), [], 'what is wrong with the editor:')
      await page.setViewportSize({ width: 740, height: 170 })
      const editor = page.getByLabel(/^Code editor/)
      await editor.tap()
      same(await isInSight(editor), true, 'the code is in sight above the keyboard:')
      same(await editor.inputValue(), 'var twoSum = () => "a"', 'her code:')
      await page.setViewportSize(PHONE)
    })
    await check('A SQL problem reads well, and quotes come out straight in a query too', async () => {
      await chitra.go('/practice/sql/sq-popular-branches')
      same(await misfits(page), [], 'what is wrong with the problem:')
      await tab('Your code').tap()
      const query = page.getByLabel('SQL query')
      await query.fill('')
      await query.tap()
      for (const typed of ['select ', '‘', 'CS', '’']) await page.keyboard.insertText(typed)
      same(await query.inputValue(), "select 'CS'", 'her query:')
      same(await misfits(page), [], 'what is wrong with the query:')
    })
    await check('She writes an answer to a case, has it checked and reads the feedback', async () => {
      await chitra.go('/practice/case/pc-chai-on-campus')
      const answer = page.getByRole('textbox', { name: 'Your answer' })
      const send = page.getByRole('button', { name: 'Check my answer' })
      await answer.tap()
      await page.setViewportSize(WITH_KEYBOARD)
      await page.keyboard.insertText(ANSWER)
      same([await isInSight(answer), await isInSight(send)], [true, true], 'her answer and the button are in sight above the keyboard:')
      await send.tap()
      await page.setViewportSize(PHONE)
      await page.getByRole('button', { name: 'Read the feedback' }).tap()
      const heading = page.getByRole('heading', { name: 'Feedback on your answer' })
      same(await isInSight(heading), true, 'the feedback is in sight:')
      same(await misfits(page), [], 'what is wrong with the page:')
    })
    await check('Pressing her words in a problem goes to them in her answer, with no keyboard over it', async () => {
      const mine = page.getByRole('button', { name: /^“10,000 x 40%.*find it in your answer$/ })
      await mine.tap()
      same(await isInSight(page.getByRole('textbox', { name: 'Your answer' })), true, 'her answer is in sight:')
      same(await page.evaluate('document.activeElement.tagName'), 'BUTTON', 'what has the focus:')
      // The marks are a copy of the text over the box. If the two wrap differently, the marks are on the wrong words.
      const heights = await page.evaluate<number[]>(`(() => {
        const box = document.querySelector('textarea'), copy = box.nextElementSibling.firstElementChild
        const old = box.style.height
        box.style.height = '0'
        const text = box.scrollHeight
        box.style.height = old
        return [text, copy.offsetHeight]
      })()`)
      same(heights[1] - heights[0] >= 0 && heights[1] - heights[0] <= 30, true, `the text is ${heights[0]} px high and its marks ${heights[1]}, with one empty line:`)
    })
    await check('She can open every question and the worked solution, and tick the case', async () => {
      const next = page.getByRole('button', { name: /^Open question/ })
      while (await next.count()) await next.tap()
      await page.getByRole('button', { name: 'Show the worked solution' }).tap()
      same(await isInSight(page.getByRole('heading', { name: 'Worked solution' })), true, 'the solution is in sight:')
      await chitra.save('/me/items', () => page.getByRole('checkbox', { name: /^I have worked through/ }).tap())
      same(await misfits(page), [], 'what is wrong with the page:')
    })
    await check('An address with no problem still has the menu', async () => {
      await chitra.go('/practice/no-such-problem')
      await page.getByRole('button', { name: /^Menu/ }).tap()
      await page.locator('#menu').getByRole('link', { name: 'Study material' }).tap()
      await shows(page.getByRole('heading', { level: 1 }), 'Study material')
      await gone(page.locator('#menu'), 'menu')
    })
  },
}
