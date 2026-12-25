import type { Company } from '@shared/contracts/bluebook'
import { gone, lacks, Mismatch, same, shows, textOf } from '../check'
import { misfits } from '../fits'
import { PHONE, type Feature } from '../visit'

export const blueBook: Feature = {
  name: 'Blue Book',
  async run({ check, open }) {
    const asha = await open('asha')
    const { page } = asha
    const main = page.getByRole('main')
    const cells = (column: number) => page.locator(`tbody td:nth-child(${column})`)
    const entries = (await asha.api('GET', '/bluebook/companies')).json<Company[]>()

    const role = page.getByLabel('Role', { exact: true })
    const ofRole = (id: string) => entries.filter((c) => c.profile === id)

    await check('Asha prepares for SDE, so it opens on the SDE entries only', async () => {
      await asha.go('/blue-book')
      await shows(main, `${ofRole('sde').length} entries`)
      same(await page.locator('tbody tr').count(), ofRole('sde').length, 'rows:')
    })
    await check('"All roles" shows every entry, with each role under its own heading', async () => {
      await role.selectOption('All roles')
      await shows(main, `${entries.length} entries`)
      const quant = main.locator('section').filter({ has: page.getByRole('heading', { name: 'Quant', exact: true }) })
      same(await quant.locator('tbody tr').count(), ofRole('quant').length, 'rows under Quant:')
    })
    await check('Searching for Optiver under SDE says that other roles have it, and shows them', async () => {
      await role.selectOption('SDE')
      await page.getByLabel('Search companies or topics').fill('Optiver')
      await shows(main, 'No SDE entry matches')
      await page.getByRole('button', { name: 'Show all roles' }).click()
      await shows(main, `${entries.filter((c) => c.name.includes('Optiver')).length} entries`)
      await gone(cells(1).filter({ hasNotText: 'Optiver' }), 'other companies')
    })
    await check('Optiver’s page shows its rounds and facts', async () => {
      await page.getByRole('link', { name: 'Optiver' }).first().click()
      await shows(page.getByRole('heading', { level: 1 }), 'Optiver')
      await shows(main, 'Selection rounds')
      await shows(main, 'Stipend')
    })
    await check('Below that, it keeps the company’s own guides apart from what students wrote', async () => {
      const part = (heading: string) =>
        main.locator('section').filter({ has: page.getByRole('heading', { name: heading, exact: true }) })
      await part('What the company says').getByRole('link', { name: 'Trading internship and sample projects' }).waitFor()
      const byOthers = await shows(part('Write-ups and forum posts by others'), 'Optiver trader, summer 2026')
      if (byOthers.includes('sample projects')) throw new Error('The company’s own guide is listed among the write-ups')
      const findings = part('Main points from these pages')
      await shows(findings, 'Several students say')
      await findings.getByText('3 sources').first().click()
      await findings.getByRole('link', { name: 'Optiver trader, summer 2026' }).waitFor()
    })
    await check('When those links don’t load, it says so, and Try again brings them back', async () => {
      const script = /\/assets\/index-.*\.js/
      await asha.go('/blue-book?profile=all&q=Optiver')
      await cells(1).first().waitFor()
      await page.route(script, (route) => route.abort())
      await page.getByRole('link', { name: 'Optiver' }).first().click()
      await shows(main, 'The links to other sites didn’t load')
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
      await role.selectOption('Quant')
      await shows(main, `${ofRole('quant').filter((c) => c.edition === '2025-26').length} entries`)
      await gone(cells(6).filter({ hasNotText: '2025-26' }), 'other seasons')
    })
    await check('Sorting by stipend puts the highest first', async () => {
      await page.getByRole('button', { name: 'Stipend' }).click()
      await shows(page.getByRole('columnheader', { name: 'Stipend' }).and(page.locator('[aria-sort=descending]')), 'Stipend')
      const [first, second] = (await cells(3).allInnerTexts()).map((text) => Number(text.replaceAll(',', '').match(/\d+/)?.[0]))
      if (!(first >= second)) throw new Error(`The first two stipends are ${first} and ${second}`)
    })
    await check('Numbers sets Quant next to the other roles', async () => {
      await page.getByRole('tab', { name: 'Numbers' }).click()
      await shows(main, 'Quant next to the other roles')
      await shows(cells(1).first(), 'Quant')
    })

    const parts = page.getByRole('navigation', { name: 'Topics' })
    const pages = main.locator('section section li')
    await check('Write-ups and guides opens on the write-ups, on other sites', async () => {
      await asha.go('/blue-book')
      await page.getByRole('tab', { name: 'Write-ups and guides' }).click()
      await shows(main, /[1-9]\d* pages/)
      await shows(main, 'On other sites, not from our Blue Book')
      await shows(page.getByRole('heading', { level: 2 }), 'Write-ups')
    })
    await check('A search looks through every part, and a reload keeps it and the role', async () => {
      const search = page.getByLabel('Search write-ups and guides')
      await role.selectOption('Quant')
      await search.fill('Jane Street')
      await gone(pages.filter({ hasNotText: 'Jane Street' }), 'other companies')
      const seen = await textOf(pages)
      await page.reload()
      await pages.first().waitFor()
      same(await textOf(pages), seen, 'the same pages after a reload:')
      same(await search.inputValue(), 'Jane Street', 'the search box:')
    })
    await check('"By the companies" leaves only what they published themselves', async () => {
      await parts.getByRole('link', { name: 'By the companies' }).click()
      await gone(page.getByRole('heading', { level: 2, name: 'Write-ups' }), 'write-ups by students')
      await shows(page.getByRole('heading', { level: 2 }), 'By the companies')
      await pages.first().waitFor()
    })
    await check('A search that finds nothing says so and can be cleared', async () => {
      await page.getByLabel('Search write-ups and guides').fill('zebra umbrella')
      await shows(main, 'No page matches')
      await page.getByRole('button', { name: 'Clear filters' }).click()
      await shows(main, /[1-9]\d* pages/)
    })
    await check('A page’s company leads to its entries, whatever their role', async () => {
      await pages.getByRole('link').and(page.locator('[href*="/blue-book?"]')).first().click()
      const name = await page.getByLabel('Search companies or topics').inputValue()
      await shows(cells(1), name)
    })

    const bala = await open('bala', PHONE)
    const phone = bala.page
    const rows = phone.locator('tbody tr')
    await check('On a phone a field sorts the entries, and each has its name, season and facts', async () => {
      await bala.go('/blue-book?profile=quant')
      await phone.getByLabel('Sort by').selectOption('Highest stipend')
      const best = await textOf(rows.first())
      await phone.getByLabel('Sort by').selectOption('Lowest stipend')
      await gone(rows.first().filter({ hasText: best }), 'the highest stipend at the top')
      same(await rows.locator('a > span:first-child').filter({ hasText: /\S/ }).count(), ofRole('quant').length, 'rows with a name:')
      same(await rows.filter({ hasText: /20\d\d-\d\d/ }).count(), ofRole('quant').length, 'rows with a season:')
      await phone.getByLabel('Season').selectOption('2025-26')
      await gone(rows.filter({ hasNotText: '2025-26' }), 'other seasons')
    })
    await check('A press anywhere on an entry opens it, with the cutoff and pay before the rounds', async () => {
      await bala.go('/blue-book?profile=quant&q=Optiver')
      await rows.first().tap({ position: { x: 200, y: 90 } })
      const top = async (name: string) => (await phone.getByRole('heading', { name, exact: true }).boundingBox())!.y
      await phone.getByRole('heading', { name: 'Selection rounds' }).waitFor()
      if ((await top('Cutoff and pay')) > (await top('Selection rounds'))) throw new Mismatch('cutoff and pay first', 'the rounds are above them', phone)
      await phone.getByText(/^\d+ sources$/).first().tap()
      same(await misfits(phone), [], 'what is wrong with the page:')
    })
  },
}
