import { same, shows } from '../check'
import type { Feature, Person } from '../visit'

export const profile: Feature = {
  name: 'Profile and streak',
  async run({ check, open }) {
    const [asha, bala, chitra] = await Promise.all([open('asha'), open('bala'), open('chitra')])
    const main = asha.page.getByRole('main')
    const streak = (who: Person) => who.page.getByText(/^\d+ day streak$/)
    const role = (name: string) => asha.page.getByRole('checkbox', { name })

    await check('Asha was active on the last 4 days: her profile says a 4-day streak, best 6', async () => {
      await asha.go('/profile')
      await shows(streak(asha), '4 day streak')
      await shows(main, 'Best 6. Active on 10 days so far.')
      await shows(asha.page.getByLabel('Streak'), '4-day streak')
    })
    await check('Chitra missed yesterday: her streak is 0, best 3', async () => {
      await chitra.go('/profile')
      await shows(streak(chitra), '0 day streak')
      await shows(chitra.page.getByRole('main'), 'Best 3.')
      await shows(chitra.page.getByLabel('Streak'), 'No streak right now')
    })
    await check('Bala logs study: his streak goes from 2 to 3, and he can’t log twice', async () => {
      await bala.go('/profile')
      await shows(streak(bala), '2 day streak')
      await bala.page.getByRole('button', { name: 'Log study' }).click()
      await shows(streak(bala), '3 day streak')
      await bala.page.reload()
      await bala.save('/me/activity', () => bala.page.getByRole('button', { name: 'Log study' }).click())
      await shows(bala.page.getByRole('main'), '1 of 3 done today')
    })
    await check('Asha changes her year and CGPA, and they are still there after a reload', async () => {
      await asha.page.getByLabel('Year').selectOption('4th year')
      await asha.page.getByLabel('CGPA').fill('9.25')
      await asha.page.getByRole('button', { name: 'Save changes' }).click()
      await shows(asha.page.getByRole('status'), 'Saved')
      await asha.page.reload()
      await shows(main, 'ZZ24B101 · Computer Science & Engineering · 4th year')
      await asha.page.locator('input[aria-label=CGPA][value="9.25"]').waitFor()
    })
    await check('A CGPA above 10 is refused with a reason', async () => {
      await asha.page.getByLabel('CGPA').fill('11')
      await asha.page.getByRole('button', { name: 'Save changes' }).click()
      await shows(asha.page.getByRole('alert'), 'Enter a CGPA from 0 to 10')
    })
    await check('She adds Consulting as a role and drops Quant, and the sidebar follows', async () => {
      await asha.save('/me/profile', () => role('Consulting').click())
      await asha.save('/me/profile', () => role('Quant').click())
      await asha.go('/')
      await asha.page.getByRole('button', { name: 'Preparing for SDE. Change role' }).click()
      await asha.page.getByRole('button', { name: 'Consulting', exact: true }).waitFor()
      same(await asha.page.getByRole('button', { name: 'Quant', exact: true }).count(), 0, 'Quant in the list:')
    })
    await check('She raises her daily goal from 3 to 4', async () => {
      await asha.go('/profile')
      await asha.save('/me/settings', () => asha.page.getByRole('button', { name: 'Raise daily goal' }).click())
      await asha.page.reload()
      await shows(main, '0 of 4 done today')
    })
  },
}
