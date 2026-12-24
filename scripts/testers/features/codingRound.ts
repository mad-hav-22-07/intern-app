import { SOLUTIONS } from '../../solutions'
import { shows } from '../check'
import type { Feature } from '../visit'

const ROUND = 'One string problem'
const CODE = SOLUTIONS['cp-tp-mirror-message'].javascript!

export const codingRound: Feature = {
  name: 'Coding round',
  async run({ check, open }) {
    const asha = await open('asha')
    const { page } = asha
    const main = page.getByRole('main')

    await check(`Asha starts the round "${ROUND}" and submits a solution in JavaScript`, async () => {
      await asha.go('/mock-exam')
      await page.getByRole('link', { name: `Start: ${ROUND}` }).click()
      await page.getByRole('button', { name: /start$/i }).click()
      await page.getByLabel('Language').selectOption('JavaScript')
      await page.getByLabel(/^Code editor/).fill(CODE)
      await page.getByRole('button', { name: 'Submit', exact: true }).click()
      await shows(page.locator('body'), /Accepted (\d+) of \1 cases passed/)
    })
    await check('Ending it shows the report, and saves the round', async () => {
      await page.getByRole('button', { name: 'End round' }).click()
      await page.getByRole('button', { name: 'End and see the report' }).click()
      await shows(main, 'Problems solved 1 of 1')
      await shows(main, 'Saved. You can open this again whenever you like, in My attempts')
    })
    await check('She opens it again and finds the code she submitted', async () => {
      await main.getByRole('link', { name: 'My attempts' }).click()
      await page.getByRole('link', { name: `Review ${ROUND}` }).click()
      await shows(main, /(\d+) of \1 test cases passed · JavaScript/)
      await shows(page.getByLabel(/^Your code for/), CODE.trim().split('\n')[0])
      await page.getByRole('link', { name: 'My attempts' }).last().click()
      await shows(page.getByRole('row'), ROUND)
    })
    await check('With the judge down, a Python round she ends is still there after a reload, with its code', async () => {
      // The judge is another site, so nothing here reaches it.
      await asha.go('/mock-exam?paper=cr2')
      await page.getByRole('button', { name: /start$/i }).click()
      await page.getByLabel(/^Code editor/).fill('# my own try')
      await page.getByRole('button', { name: 'Submit', exact: true }).click()
      await shows(page.locator('body'), 'Your code was not run')
      await page.getByRole('button', { name: 'End round' }).click()
      await page.getByRole('button', { name: 'End and see the report' }).click()
      await shows(main, 'Not judged')
      await asha.go('/attempts')
      await page.reload()
      await shows(page.getByRole('row').nth(1), /One array problem.*Not judged yet/)
      await page.getByRole('link', { name: 'Open One array problem' }).click()
      await main.getByText('Your submission, not judged').click()
      await shows(main, '# my own try')
    })
  },
}
