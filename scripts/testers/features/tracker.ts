import { same, shows } from '../check'
import type { Feature } from '../visit'

export const tracker: Feature = {
  name: 'Study tracker',
  async run({ check, open }) {
    const asha = await open('asha')
    const { page } = asha
    const main = page.getByRole('main')
    const third = page.getByRole('checkbox', { name: 'Problems 1 to 56, 3', exact: true })

    await check('Asha opens a tracker from her dashboard', async () => {
      await asha.go('/')
      await page.getByRole('tab', { name: 'Quant' }).click()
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
  },
}
