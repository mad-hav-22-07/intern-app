import { eq } from 'drizzle-orm'
import type { FeedbackStatus } from '../../../shared/contracts/feedback'
import type { Me } from '../../../shared/contracts/me'
import { aiUsage } from '../../../api/src/db/schema'
import { DAILY } from '../../../src/data/daily'
import { gone, same, shows } from '../check'
import type { Feature } from '../visit'

const CASE = '/practice/case/pc-chai-on-campus'
const WRONG_SUM = '10,000 x 40% x 1.5 = 8,000 cups'
const ANSWER = `Only students buy tea outside the mess.\n${WRONG_SUM}\nSo about 8,000 cups a day.`

export const caseFeedback: Feature = {
  name: 'Feedback on a case',
  async run({ check, open, db }) {
    const [asha, bala] = await Promise.all([open('asha'), open('bala')])
    const { page } = asha
    const main = page.getByRole('main')
    const answer = page.getByRole('textbox', { name: 'Your answer' })
    const send = page.getByRole('button', { name: /^Check my answer/ })
    const feedback = page.getByRole('region', { name: 'Feedback on your answer' })
    const left = async () => (await asha.api('GET', '/feedback')).json<FeedbackStatus>().checksLeftToday

    await check('Before the first check the page says that the answer goes to Claude', async () => {
      await asha.go(CASE)
      await shows(main, 'Check my answer sends it to Claude, an AI model made by Anthropic, without your name.')
      await shows(main, '10 checks left today')
    })
    await check('With nothing written, or only a few words, nothing is sent', async () => {
      await send.click()
      await shows(page.getByRole('alert'), 'Nothing is written yet')
      await answer.fill('5,000 cups')
      await send.click()
      await shows(page.getByRole('alert'), 'too short to check')
      same(await left(), 10, 'checks left:')
    })
    await check('While her answer is checked she can open a question', async () => {
      await answer.fill(ANSWER)
      await send.click()
      await shows(main, 'This can take half a minute')
      await page.getByRole('button', { name: /^Open question 1 of/ }).click()
      await shows(main, 'This can take half a minute')
    })
    await check('Her wrong sum comes first, with the right result, and the parts beside it', async () => {
      await page.getByRole('button', { name: 'Read the feedback' }).click()
      const first = feedback.getByRole('list', { name: 'Problems, worst first' }).getByRole('listitem').first()
      await shows(first, '10,000 × 40% × 1.5 comes to 6,000, not 8,000.')
      await shows(first, 'Write 6,000 here.')
      await shows(feedback, 'Missing Cross-check')
      same(await left(), 9, 'checks left:')
    })
    await check('Pressing her own words in a problem selects them in her answer', async () => {
      await feedback.getByRole('button', { name: /^“10,000 x 40%.*find it in your answer$/ }).click()
      const selected = await page.evaluate<string>('getSelection().toString()')
      same(WRONG_SUM.startsWith(selected) && selected.length > 20, true, `"${selected}" are her words:`)
    })
    await check('Both are there after a reload, and Bala sees neither', async () => {
      await page.reload()
      await shows(feedback, 'comes to 6,000, not 8,000.')
      same(await answer.inputValue(), ANSWER, 'her answer:')
      await bala.go(CASE)
      await shows(bala.page.getByRole('main'), '10 checks left today')
      same(await bala.page.getByRole('region', { name: 'Feedback on your answer' }).count(), 0, 'feedback he sees:')
    })
    await check('When she corrects her answer the feedback stays, and says that it is about the old one', async () => {
      await answer.fill(`${ANSWER.replaceAll('8,000', '6,000')} [good]`)
      await shows(feedback, 'You’ve changed your answer since.')
      await shows(feedback, 'comes to 6,000, not 8,000.')
      await send.click()
      await shows(feedback, 'Claude found no problem to point out.')
      await gone(feedback.getByText('You’ve changed your answer since.'), 'note about the old answer')
    })
    await check('A check that fails says why and keeps the last feedback', async () => {
      const error = { code: 'feedback_busy', message: 'Too many answers are being checked at once.' }
      await page.route('**/api/feedback', (route) =>
        route.request().method() === 'POST' ? route.fulfill({ status: 503, json: { error } }) : route.continue(),
      )
      await answer.fill(ANSWER)
      await send.click()
      await shows(page.getByRole('alert'), error.message)
      await page.unroute('**/api/feedback')
      await shows(feedback, 'Claude found no problem to point out.')
      await shows(main, '8 checks left today')
    })
    await check('After the last check of the day she can read the feedback, but not check again until midnight', async () => {
      const { profile } = (await asha.api('GET', '/me')).json<Me>()
      await db.update(aiUsage).set({ checks: 9 }).where(eq(aiUsage.userId, profile.id))
      await send.click()
      await shows(main, 'You’ve had all of today’s answers checked. You get more after midnight.')
      await shows(feedback, 'comes to 6,000, not 8,000.')
      await answer.fill(`${ANSWER} And staff.`)
      await gone(page.getByRole('button', { name: /^(Check my answer|Read the feedback)/ }), 'button to check it')
    })
    await check('When the credits are used up the page says so, keeps his answer and still has our solution', async () => {
      await bala.go(CASE)
      const his = bala.page.getByRole('main')
      const text = `${ANSWER} [no credit]`
      await his.getByRole('textbox', { name: 'Your answer' }).fill(text)
      await his.getByRole('button', { name: 'Check my answer' }).click()
      await shows(bala.page.getByRole('alert'), 'Checking answers has used up its credits, so it stops until they are renewed.')
      await his.getByRole('button', { name: /^Open question 1 of/ }).waitFor()
      await bala.page.reload()
      same(await his.getByRole('textbox', { name: 'Your answer' }).inputValue(), text, 'his answer:')
      await shows(his, '10 checks left today')
    }, 'no API credits left')
    await check('The guesstimate of the day is checked too, and is empty when it comes back', async () => {
      const his = bala.page.getByRole('main')
      const box = his.getByRole('textbox', { name: 'Your answer' })
      const day = 86_400_000
      let at = Date.now()
      const openDay = async () => {
        await bala.page.clock.setFixedTime(at)
        await bala.go('/daily?role=consult')
        await box.waitFor()
      }
      await openDay()
      while (!(await his.getByText(/^Guesstimate of the day/).count())) {
        at += day
        await openDay()
      }
      await box.fill(ANSWER)
      await his.getByRole('button', { name: 'Check my answer' }).click()
      await his.getByRole('button', { name: 'Read the feedback' }).click()
      await shows(his, '10,000 × 40% × 1.5 comes to 6,000, not 8,000.')
      at += DAILY.consult.length * day
      await openDay()
      same(await box.inputValue(), '', 'his answer the next time:')
      same(await his.getByText('Feedback on your answer').count(), 0, 'old feedback:')
    })
    await check('Without a key the page says so, and the case works as before', async () => {
      await bala.page.route('**/api/feedback', (route) => route.fulfill({ json: { on: false, checksLeftToday: 10 } }))
      await bala.go(CASE)
      const his = bala.page.getByRole('main')
      await shows(his, 'Checking answers isn’t switched on yet, so yours isn’t sent to us.')
      same(await his.getByRole('button', { name: /^Check my answer/ }).count(), 0, 'buttons to check it:')
      await his.getByRole('button', { name: /^Open question 1 of/ }).click()
      await his.getByRole('button', { name: /^Show a good answer/ }).waitFor()
    })
  },
}
