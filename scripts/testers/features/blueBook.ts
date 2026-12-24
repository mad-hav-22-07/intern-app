import type { Company } from '@shared/contracts/bluebook'
import { gone, lacks, same, shows, textOf } from '../check'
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
    await check("Below that, it keeps the company's own guides apart from what students wrote", async () => {
      const part = (heading: string) =>
        main.locator('section').filter({ has: page.getByRole('heading', { name: heading, exact: true }) })
      await part('What the company says').getByRole('link', { name: 'Trading internship and sample projects' }).waitFor()
      const byOthers = await shows(part('Write-ups and forum posts by others'), 'Optiver trader, summer 2026')
      if (byOthers.includes('sample projects')) throw new Error("The company's own guide is listed among the write-ups")
      const findings = part('Main points from these pages')
      await shows(findings, 'Several students say')
      await findings.getByText('3 sources').first().click()
      await findings.getByRole('link', { name: 'Optiver trader, summer 2026' }).waitFor()
    })
    await check("When those links don't load, it says so, and Try again brings them back", async () => {
      const script = /\/assets\/index-.*\.js/
      await asha.go('/blue-book?q=Optiver')
      await cells(1).first().waitFor()
      await page.route(script, (route) => route.abort())
      await page.getByRole('link', { name: 'Optiver' }).first().click()
      await shows(main, "The links to other sites didn't load")
      await page.unroute(script)
      await page.getByRole('button', { name: 'Try again' }).click()
      await shows(main, 'From outside the Blue Book')
    })
    await check('A company nobody has written about has no such part', async () => {
      const none = entries.find((c) => c.name === 'Tech Mahindra')!
      await asha.go(`/blue-book/${none.id}`)
      await shows(page.getByRole('heading', { level: 1 }), none.name)
      await page.waitForLoadState('networkidle')
      await lacks(main, 'From outside the Blue Book')
      await page.goBack()
    })
    await check('Going back keeps the search', async () => {
      await main.getByRole('link', { name: 'Blue Book', exact: true }).click()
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
    await check('Write-ups and guides opens a list of pages on other sites', async () => {
      await asha.go('/blue-book')
      await page.getByRole('tab', { name: 'Write-ups and guides' }).click()
      await shows(main, /([1-9]\d*) of \1 pages/)
      await shows(main, 'None of this is from our Blue Book')
    })
    await check('Asking for guides by the company itself leaves only those', async () => {
      await page.getByLabel('Kind').selectOption('By the company itself')
      await gone(cells(3).filter({ hasNotText: 'By the company' }), 'pages by anyone else')
      await cells(3).first().waitFor()
    })
    await check('Adding a role and a search narrows it, and a reload keeps all three', async () => {
      const search = page.getByLabel('Search write-ups and guides')
      await page.getByLabel('Role', { exact: true }).selectOption('Quant')
      await search.fill('Jane Street')
      await gone(cells(2).filter({ hasNotText: 'Jane Street' }), 'other companies')
      const seen = await textOf(cells(1))
      await page.reload()
      await cells(1).first().waitFor()
      same(await textOf(cells(1)), seen, 'the same pages after a reload:')
      same(await search.inputValue(), 'Jane Street', 'the search box:')
    })
    await check('A search that finds nothing says so and can be cleared', async () => {
      await page.getByLabel('Search write-ups and guides').fill('zebra umbrella')
      await shows(main, 'No page matches these filters')
      await page.getByRole('button', { name: 'Clear filters' }).click()
      await shows(main, /([1-9]\d*) of \1 pages/)
    })
    await check("A page's company leads to its entry", async () => {
      await cells(2).getByRole('link').first().click()
      const name = await page.getByLabel('Filter by company, role or topic').inputValue()
      await shows(cells(1), name)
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
