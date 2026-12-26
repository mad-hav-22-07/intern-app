import type { AttemptSummary } from '@shared/contracts/attempts'
import { Mismatch, same, shows } from '../check'
import { fitsEverySize } from '../fits'
import { answerPaper, PAPER, QUESTIONS, submitPaper } from '../paper'
import { PHONE, type Feature } from '../visit'

export const mockExam: Feature = {
  name: 'Mock exams',
  async run({ check, open }) {
    const bala = await open('bala')
    const { page } = bala
    const main = page.getByRole('main')
    const start = page.getByRole('link', { name: `Start: ${PAPER}` })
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
    await check('Only consulting papers are listed, with the borrowed one last under its own heading', async () => {
      await start.waitFor()
      same(await main.getByRole('link', { name: 'Start: CS fundamentals' }).count(), 0, 'SDE papers:')
      const borrowed = main.locator('section').filter({ has: page.getByRole('heading', { name: 'Borrowed from other roles' }) })
      await shows(borrowed, 'Aptitude and verbal From FMCG')
    })
    await check(`Bala opens the ${PAPER} paper, reads the rules and starts it`, async () => {
      await start.click()
      await shows(main, 'The clock starts when you press Start')
      await page.getByRole('button', { name: 'Start', exact: true }).click()
      await shows(main, `Question 1 of ${QUESTIONS}`)
    })
    await check('Leaving halfway asks first', async () => {
      await page.getByRole('link', { name: 'Forum' }).click()
      await shows(page.getByRole('dialog'), 'Leave this paper?')
      await page.getByRole('button', { name: 'Stay' }).click()
    })
    await check('A reload in the middle loses no answer, and he can come back to it from the list', async () => {
      await main.locator('button[aria-pressed]').filter({ hasText: /^A/ }).click()
      await page.getByRole('button', { name: 'Next' }).click()
      await shows(main, `Question 2 of ${QUESTIONS}`)
      await page.reload()
      await shows(main, `Question 2 of ${QUESTIONS}`)
      await shows(main, `1 of ${QUESTIONS} answered`)
      await page.getByRole('link', { name: 'Mock exams', exact: true }).first().click()
      await page.getByRole('button', { name: 'Leave' }).click()
      await page.getByRole('link', { name: `Carry on: ${PAPER}` }).click()
      await shows(main, `1 of ${QUESTIONS} answered`)
      await page.getByRole('button', { name: 'Previous' }).click()
    })
    await check('He gets 5 right, 1 wrong and skips 2: it is marked 5 out of 8', async () => {
      await answerPaper(page, 5)
      await shows(main, '5/8')
      await shows(main, /Correct 5 Wrong 1 Not attempted 2/)
      first = await questions()
    })
    await check('Every question is explained, and the paper counts toward today', async () => {
      await shows(review.last(), 'You picked this')
      await shows(review.last(), 'Right answer')
      await shows(page.getByLabel('Streak'), '1 done today')
    })
    await check('The result says where to find it again, and there are the same questions and what he picked', async () => {
      const marked = await review.allInnerTexts()
      await shows(main, 'You can open this again whenever you like, in My attempts')
      await main.getByRole('link', { name: 'My attempts' }).click()
      await page.getByRole('link', { name: `Review ${PAPER}` }).first().click()
      await shows(main, /Correct 5 Wrong 1 Not attempted 2/)
      same(await review.allInnerTexts(), marked, 'the questions as they were marked:')
    })
    await check('Asha can’t open it', async () => {
      const [{ id }] = (await bala.api('GET', '/attempts')).json<AttemptSummary[]>()
      const asha = await open('asha')
      same((await asha.api('GET', `/attempts/${id}`)).status, 404, 'answer')
      await asha.go(`/attempts/${id}`)
      await shows(asha.page.getByRole('main'), 'No attempt of yours is here')
    })
    await check('The second time, the questions are different', async () => {
      await page.getByRole('link', { name: 'Mock exams' }).click()
      await shows(main, 'Last try 5/8')
      await start.click()
      await page.getByRole('button', { name: 'Start', exact: true }).click()
      await shows(main, `Question 1 of ${QUESTIONS}`)
      await submitPaper(page)
      const again = await questions()
      if (again.join() === first.join()) throw new Mismatch('other questions than the first time', again.join(' / '), page)
    })
    await check('Submitting it empty scores 0', async () => {
      await shows(main, '0/8')
      await shows(main, 'Not attempted 8')
    })

    const { page: phone, go } = await open('bala', PHONE)
    const tap = (name: string) => phone.getByRole('button', { name, exact: true }).tap()
    await check('On a phone he always sees the clock and the buttons, and each question starts at the same place', async () => {
      await go('/mock-exam?paper=e1')
      await fitsEverySize(phone, 'the rules')
      await tap('Start')
      await shows(phone.getByRole('main'), 'Question 1 of 20')
      await fitsEverySize(phone, 'the paper')
      const heights = new Set<number>()
      for (let n = 2; n <= 5; n++) {
        await phone.getByRole('main').locator('button[aria-pressed]').filter({ hasText: /^A/ }).tap()
        await tap('Next')
        await shows(phone.getByRole('main'), `Question ${n} of 20`)
        same(await phone.getByRole('timer').evaluate((el) => document.elementFromPoint(...(({ x, y }) => [x + 2, y + 5] as const)(el.getBoundingClientRect())) === el), true, 'the clock in sight:')
        heights.add(Math.round((await phone.getByRole('heading', { name: /^Question/ }).boundingBox())!.y))
      }
      same(heights.size, 1, 'places where a question started:')
    })
    await check('All questions open in a dialog, where he goes to the last one and submits', async () => {
      await tap('All questions')
      const dialog = phone.getByRole('dialog')
      await shows(dialog, '4 answered')
      await fitsEverySize(phone, 'all questions', '[role="dialog"]')
      await dialog.getByRole('button', { name: 'Question 20, not seen' }).tap()
      await shows(phone.getByRole('main'), 'Question 20 of 20')
      await tap('Submit paper')
      await shows(dialog, '4 of 20 answered')
      await tap('Submit')
    })
    await check('His score comes before the questions, at the top of the screen', async () => {
      const questions = phone.getByRole('heading', { name: 'Question review' })
      await questions.waitFor()
      same(await phone.evaluate(() => window.scrollY), 0, 'the page is scrolled down by')
      const score = (await phone.getByText('questions right').boundingBox())!
      same(score.y < (await questions.boundingBox())!.y, true, 'the score above the questions:')
      await fitsEverySize(phone, 'the review')
    })
  },
}
