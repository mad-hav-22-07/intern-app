import type { AttemptSummary } from '@shared/contracts/attempts'
import { Mismatch, same, shows } from '../check'
import { answerPaper, PAPER, QUESTIONS, submitPaper } from '../paper'
import type { Feature } from '../visit'

export const mockExam: Feature = {
  name: 'Mock exams',
  async run({ check, open }) {
    const bala = await open('bala')
    const { page } = bala
    const main = page.getByRole('main')
    const start = page.getByRole('button', { name: `Start: ${PAPER}` })
    const review = main.getByRole('list').last().getByRole('listitem')
    /** The questions on the result page, without what was picked. */
    const questions = async () => (await review.locator('p').first().or(review.locator('p:first-child')).allInnerTexts()).filter(Boolean)
    let first: string[] = []

    await check('The page says which companies allow AI tools, and links to each', async () => {
      // The paper he takes is a consulting one, and My attempts lists only the current role.
      await bala.go('/mock-exam?role=consult')
      const line = main.getByRole('listitem').filter({ hasText: 'Rules on AI tools differ' })
      await shows(line, 'NVIDIA')
      same(await line.getByRole('link').count(), 5, 'links:')
    })
    await check(`Bala starts the ${PAPER} paper`, async () => {
      await start.click()
      await shows(main, `Question 1 of ${QUESTIONS}`)
    })
    await check('Leaving halfway asks first', async () => {
      await page.getByRole('link', { name: 'Forum' }).click()
      await shows(page.getByRole('dialog'), 'Leave this paper?')
      await page.getByRole('button', { name: 'Stay' }).click()
    })
    await check('He gets 5 right, 1 wrong and skips 2: it is marked 5 out of 8', async () => {
      await answerPaper(page, 5)
      await shows(main, '5/8')
      await shows(main, /Correct 5 Wrong 1 Not attempted 2/)
      first = await questions()
    })
    await check('Every question is explained, and the paper counts toward today', async () => {
      await shows(review.last(), /Correct: .+ you chose /)
      await shows(page.getByLabel('Streak'), '1 done today')
    })
    await check('He opens the paper again from My attempts, with the same questions and what he picked', async () => {
      const marked = await review.allInnerTexts()
      await page.getByRole('link', { name: 'My attempts' }).click()
      await page.getByRole('link', { name: `Review ${PAPER}` }).first().click()
      await shows(main, /Correct 5 Wrong 1 Not attempted 2/)
      same(await review.allInnerTexts(), marked, 'the questions as they were marked:')
    })
    await check("Asha can't open it", async () => {
      const [{ id }] = (await bala.api('GET', '/attempts')).json<AttemptSummary[]>()
      const asha = await open('asha')
      same((await asha.api('GET', `/attempts/${id}`)).status, 404, 'answer')
      await asha.go(`/attempts/${id}`)
      await shows(asha.page.getByRole('main'), 'No attempt of yours is here')
    })
    await check('The second time, the questions are different', async () => {
      await page.getByRole('link', { name: 'Mock exams' }).click()
      await start.click()
      await shows(main, `Question 1 of ${QUESTIONS}`)
      await submitPaper(page)
      const again = await questions()
      if (again.join() === first.join()) throw new Mismatch('other questions than the first time', again.join(' / '), page)
    })
    await check('Submitting it empty scores 0', async () => {
      await shows(main, '0/8')
      await shows(main, 'Not attempted 8')
    })
  },
}
