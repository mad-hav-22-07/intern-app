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
  },
}
