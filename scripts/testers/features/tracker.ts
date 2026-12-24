import { same, shows } from '../check'
import type { Feature } from '../visit'

export const tracker: Feature = {
  name: 'Study tracker',
  async run({ check, open }) {
    const asha = await open('asha')
    const { page } = asha
    const main = page.getByRole('main')
    const third = page.getByRole('checkbox', { name: 'Problems 1 to 56, 3', exact: true })

    await check('The resume section of the study material starts with the institute’s own guidelines', async () => {
      await asha.go('/material')
      const resume = page.getByRole('region', { name: 'Resume' })
      await shows(resume.getByRole('listitem').nth(0), 'Resume guidelines, 2025-26')
      await shows(resume.getByRole('listitem').nth(1), 'Internship report, 2025-26')
    })
    await check('Asha switches to Quant and opens a tracker from Home', async () => {
      await asha.go('/')
      await page.getByRole('button', { name: /^Preparing for/ }).click()
      await page.getByRole('button', { name: 'Quant', exact: true }).click()
      await main.getByRole('link', { name: 'All Quant material' }).click()
      await main.getByRole('link', { name: /^Fifty Challenging Problems/ }).first().click()
      await shows(page.getByRole('heading', { level: 1 }), 'Fifty Challenging Problems in Probability')
      await shows(main, /\b0 of \d+ done/)
    })
    await check('She ticks problem 3, and it is still ticked after a reload', async () => {
      await asha.save('/me/items', () => third.click())
      await page.reload()
      await shows(main, /\b1 of \d+ done/)
      same(await third.getAttribute('aria-checked'), 'true', 'problem 3 ticked:')
      await shows(page.getByLabel('Streak'), '1 done today')
    })
    await check('"Hide finished" leaves it out', async () => {
      await page.getByRole('checkbox', { name: 'Hide finished' }).click()
      await page.getByRole('checkbox', { name: 'Problems 1 to 56, 4', exact: true }).waitFor()
      same(await third.count(), 0, 'boxes for problem 3:')
      await page.getByRole('checkbox', { name: 'Hide finished' }).click()
    })
    await check('"Mark all done" ticks the rest without counting old work toward today', async () => {
      await asha.save('/me/items', () => page.getByRole('button', { name: 'Mark all done' }).first().click())
      await shows(main, /\b(\d+) of \1 done/)
      await page.reload()
      await shows(main, /\b(\d+) of \1 done/)
      await shows(page.getByLabel('Streak'), '1 done today')
    })
    await check('A question ticked in the question bank is ticked in its tracker too, and clears in both', async () => {
      const inBank = page.getByRole('checkbox', { name: 'Done: Dice Probability' })
      const inTracker = page.getByRole('checkbox', { name: /Dice Probability/ })
      await asha.go('/questions?role=quant&q=dice+probability')
      await asha.save('/me/items', () => inBank.click())
      await asha.go('/study/cses')
      same(await inTracker.getAttribute('aria-checked'), 'true', 'ticked in the tracker:')
      await asha.save('/me/items', () => inTracker.click())
      await asha.go('/questions?role=quant&q=dice+probability')
      same(await inBank.isChecked(), false, 'ticked in the question bank:')
    })
  },
}
