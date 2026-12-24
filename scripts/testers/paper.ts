import type { Page } from 'playwright-core'
import { bank } from '../../api/src/modules/exams/bank'
import { shows } from './check'

export const PAPER = 'Guesstimates'
export const QUESTIONS = 8

/** Each starts with its letter, which keeps out "Flag to come back". */
const optionsOf = (page: Page) => page.getByRole('main').locator('button[aria-pressed]').filter({ hasText: /^[A-D]/ })

/** Finds the answer to the question on screen. Its options are shuffled. */
async function rightOption(page: Page) {
  const shown = (await optionsOf(page).allInnerTexts()).map((text) => text.replace(/^[A-D]\s+/, ''))
  const text = await page.getByRole('main').innerText()
  const question = bank.consulting.find(
    (q) => q.options.every((option) => shown.includes(option)) && text.includes(q.text.split('\n')[0]),
  )
  if (!question) throw new Error(`This question isn’t in api/data/questions/consulting.json: ${text.slice(0, 200)}`)
  return shown.indexOf(question.options[question.answer])
}

/** Answers the first `right` questions correctly and the last one wrongly, leaves the rest, and submits. */
export async function answerPaper(page: Page, right: number) {
  const main = page.getByRole('main')
  for (let n = 1; n <= QUESTIONS; n++) {
    await shows(main, `Question ${n} of ${QUESTIONS}`)
    const answer = await rightOption(page)
    if (n <= right) await optionsOf(page).nth(answer).click()
    else if (n === QUESTIONS) await optionsOf(page).nth((answer + 1) % 4).click()
    if (n < QUESTIONS) await page.getByRole('button', { name: 'Next' }).click()
  }
  await submitPaper(page)
}

export async function submitPaper(page: Page) {
  await page.getByRole('button', { name: 'Submit paper' }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Submit', exact: true }).click()
  await page.getByRole('heading', { name: 'Question review' }).waitFor()
}
