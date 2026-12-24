import type { Company } from '@shared/contracts/bluebook'
import { gone, shows } from '../check'
import type { Feature } from '../visit'

export const blueBook: Feature = {
  name: 'Blue Book',
  async run({ check, open }) {
    const asha = await open('asha')
    const { page } = asha
    const main = page.getByRole('main')
    const cells = (column: number) => page.locator(`tbody td:nth-child(${column})`)
    const entries = (await asha.api('GET', '/bluebook/companies')).json<Company[]>()

    await check('Asha sees every entry', async () => {
      await asha.go('/blue-book')
      await shows(main, `${entries.length} of ${entries.length} entries`)
    })
    await check('Searching for Optiver leaves only Optiver', async () => {
      await page.getByLabel('Filter by company, role or topic').fill('Optiver')
      const names = entries.filter((c) => c.name.includes('Optiver'))
      await shows(main, `${names.length} of ${entries.length} entries`)
      await gone(cells(1).filter({ hasNotText: 'Optiver' }), 'other companies')
    })
    await check("Optiver's page shows its rounds and facts", async () => {
      await page.getByRole('link', { name: 'Optiver' }).first().click()
      await shows(page.getByRole('heading', { level: 1 }), 'Optiver')
      await shows(main, 'Selection rounds')
      await shows(main, 'Stipend')
    })
    await check('Going back keeps the search', async () => {
      await main.getByRole('link', { name: 'Blue Book' }).click()
      await shows(cells(1), 'Optiver')
    })
    await check('Filtering by season and role shows only those', async () => {
      await asha.go('/blue-book')
      await page.getByLabel('Season').selectOption('2025-26')
      await page.getByLabel('Role', { exact: true }).selectOption('Quant')
      const wanted = entries.filter((c) => c.edition === '2025-26' && c.profile === 'quant').length
      await shows(main, `${wanted} of ${entries.length} entries`)
      await gone(cells(2).filter({ hasNotText: 'Quant' }), 'other roles')
      await gone(cells(3).filter({ hasNotText: '2025-26' }), 'other seasons')
    })
    await check('A question about numbers is counted from the entries, and the count is right', async () => {
      const open = entries.filter((c) => c.profile === 'quant' && (c.allBranches || c.depts.includes('ME'))).length
      await asha.go('/blue-book')
      await page.getByLabel('Ask the Blue Book').fill('How many quant companies take mechanical students?')
      await page.getByRole('button', { name: 'Ask', exact: true }).click()
      await shows(main, `There are ${open} quant entries open to ME`)
      await shows(main, "Worked out from the book's entries, not by AI")
    })
    await check('A question about one company finds its entries', async () => {
      await page.getByLabel('Ask the Blue Book').fill('What does Optiver ask in the interview?')
      await page.getByRole('button', { name: 'Ask', exact: true }).click()
      await shows(main, 'Closest entries Optiver')
    })
  },
}
