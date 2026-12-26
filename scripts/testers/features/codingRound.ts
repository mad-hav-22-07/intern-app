import { SOLUTIONS } from '../../solutions'
import { same, shows } from '../check'
import { fitsEverySize, opensAtTop } from '../fits'
import { PHONE, type Feature } from '../visit'

const ROUND = 'One string problem'
const CODE = SOLUTIONS['cp-tp-mirror-message'].javascript!

/** It covers the page it was started from. */
const ROUND_ITSELF = 'body > .fixed'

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
    await check('With the judge down, a Java round she ends is still there after a reload, with its code', async () => {
      // The judge is another site, so nothing here reaches it.
      await asha.go('/mock-exam?paper=cr2')
      await shows(main, 'Only Python 3, JavaScript and TypeScript run right now.')
      await page.getByRole('button', { name: /start$/i }).click()
      await page.getByLabel('Language').selectOption('Java')
      await shows(page.locator('body'), 'Java can’t run right now.')
      await page.getByLabel(/^Code editor/).fill('// my own try')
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
      await shows(main, '// my own try')
    })

    await check('On a phone she starts the last round in the list, and first sees that a laptop is better', async () => {
      const { page: small, go: openOnPhone } = await open('asha', PHONE)
      const round = small.getByRole('link', { name: 'Start: Hard prefix sums and DP' })
      for (const size of [PHONE, { width: 740, height: 360 }]) {
        await small.setViewportSize(size)
        await openOnPhone('/mock-exam?role=quant')
        await round.tap()
        await opensAtTop(small, 'Hard prefix sums and DP')
        const warning = (await small.getByText('A laptop is better for this round.').boundingBox())!
        same(warning.y + warning.height < size.height, true, `the warning on the screen, ${size.width} wide:`)
        await small.goBack()
        await round.waitFor()
        await small.waitForLoadState('networkidle')
        same((await round.boundingBox())!.y < size.height, true, 'going back, her place in the list:')
      }
    })

    const { page: phone, go } = await open('chitra', PHONE)
    const press = (name: string) => phone.getByRole('button', { name, exact: true }).tap()
    await check('On a phone that has no fullscreen, the round says so and that a laptop is better, and still starts', async () => {
      // As on an iPhone.
      await phone.addInitScript(() => Object.defineProperty(Document.prototype, 'fullscreenEnabled', { value: undefined }))
      await go('/mock-exam?paper=cr1')
      await shows(phone.getByRole('main'), 'A laptop is better for this round.')
      await shows(phone.getByRole('main'), 'This browser can’t show a page in fullscreen, so the round runs without it.')
      await fitsEverySize(phone, 'the rules')
      await press('Start')
      await shows(phone.getByRole('heading', { level: 1 }), '1. Pair Sum')
      await fitsEverySize(phone, 'the problem', ROUND_ITSELF)
    })
    await check('She writes code, sees the result without looking for it, and goes on to the next problem', async () => {
      await phone.getByRole('tab', { name: 'Your code' }).tap()
      await phone.getByLabel('Language').selectOption('JavaScript')
      await phone.getByLabel(/^Code editor/).fill(SOLUTIONS['cp-pair-sum'].javascript!)
      await fitsEverySize(phone, 'the editor', ROUND_ITSELF)
      await phone.setViewportSize({ width: 740, height: 360 })
      await press('Submit')
      const verdict = phone.getByText('Accepted', { exact: true }).first()
      await verdict.waitFor()
      const { y } = (await verdict.boundingBox())!
      same(y > 0 && y < 340, true, 'the result on the screen:')
      await phone.setViewportSize(PHONE)
      const problem = phone.getByLabel('Which problem')
      await shows(problem.locator('option').first(), '1. Pair Sum, solved')
      await problem.selectOption({ index: 1 })
      await shows(phone.getByRole('heading', { level: 1 }), /^2\./)
    })
    await check('Her report and her saved code fit the phone', async () => {
      await press('End round')
      await press('End and see the report')
      await shows(phone.getByRole('main'), 'Problems solved 1 of 3')
      await phone.getByText('Your submission').tap()
      await fitsEverySize(phone, 'the report')
      await phone.getByRole('main').getByRole('link', { name: 'My attempts' }).tap()
      await phone.getByRole('link', { name: /^Review/ }).tap()
      await phone.getByLabel('Your code for Pair Sum').waitFor()
      await fitsEverySize(phone, 'the saved round')
    })
  },
}
