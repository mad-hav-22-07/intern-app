import { shows } from '../check'
import type { Feature } from '../visit'

export const mockInterview: Feature = {
  name: 'Mock interview',
  async run({ check, open }) {
    const asha = await open('asha')
    const { page } = asha
    const main = page.getByRole('main')

    await check('Asha starts the first round for SDE', async () => {
      await asha.go('/mock-interview')
      await page.getByRole('button', { name: /^Start / }).first().click()
      await shows(main, /Question 1 of \d+ · \d+:\d\d left/)
    })
    await check('Leaving with something written asks first', async () => {
      await page.getByRole('textbox').fill('Answer 1 from Asha')
      await page.getByRole('button', { name: /^Leave / }).click()
      await shows(page.getByRole('dialog'), 'Your answers will be lost.')
      await page.getByRole('button', { name: 'Stay' }).click()
    })
    await check('She answers every question and reads her answers back', async () => {
      const total = Number(/of (\d+)/.exec(await shows(main, /Question 1 of \d+/))![1])
      for (let n = 1; n <= total; n++) {
        await shows(main, `Question ${n} of ${total}`)
        await page.getByRole('textbox').fill(`Answer ${n} from Asha`)
        await page.getByRole('button', { name: n < total ? 'Next question' : 'Finish round' }).click()
      }
      await shows(page.getByRole('heading', { level: 1 }), 'Round finished')
      await shows(main, 'Answer 1 from Asha')
      await shows(main, `Answer ${total} from Asha`)
    })
    await check('The round counts toward today', async () => {
      await shows(page.getByLabel('Streak'), '1 done today')
    })
  },
}
