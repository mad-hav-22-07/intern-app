import { gone, same, shows, textOf } from '../check'
import type { Feature } from '../visit'

export const questionBank: Feature = {
  name: 'Question bank',
  async run({ check, open }) {
    const asha = await open('asha')
    const { page } = asha
    const rows = page.getByRole('table').getByRole('row')
    const filter = (label: string) => page.getByLabel(label, { exact: true })
    const count = page.getByText(/^\d+ questions?, \d+ done$/)
    let title = ''

    async function everyRow(column: number, wanted: string) {
      await rows.nth(1).waitFor()
      const cells = page.locator(`tbody td:nth-child(${column})`)
      await gone(cells.filter({ hasNotText: wanted }), `rows without "${wanted}"`)
    }

    await check('Asha sees questions for her roles', async () => {
      await asha.go('/questions')
      await shows(count, /^[1-9]\d* questions, 0 done/)
      await shows(filter('Role').locator('option:checked'), 'My roles')
    })
    await check('Filtering by Hard shows only hard ones', async () => {
      await filter('Difficulty').selectOption('Hard')
      await everyRow(4, 'Hard')
    })
    await check('Adding a topic narrows it further, and the link keeps both filters', async () => {
      const [topic] = (await textOf(page.locator('tbody td:nth-child(3)').first())).split(', ')
      await filter('Topic').selectOption(topic)
      await everyRow(3, topic)
      await page.reload()
      await everyRow(4, 'Hard')
      await everyRow(3, topic)
    })
    await check('Searching for words nobody used finds nothing, and says so', async () => {
      await filter('Search questions').fill('zebra umbrella')
      await shows(page.getByRole('main'), 'No question matches')
      await page.getByRole('button', { name: /^Show all/ }).click()
      await rows.nth(1).waitFor()
    })
    await check('Debugging has the projects with bugs to fix', async () => {
      await filter('Role').selectOption('SDE')
      await filter('Topic').selectOption('Debugging')
      await shows(page.getByRole('table'), 'Fix three reported bugs in a Java school system')
      await everyRow(3, 'Debugging')
      await asha.go('/questions')
    })
    await check('She ticks a question, and the tick is still there after a reload', async () => {
      const box = rows.nth(1).getByRole('checkbox')
      title = (await box.getAttribute('aria-label'))!
      await asha.save('/me/items', () => box.click())
      await page.reload()
      await page.getByRole('checkbox', { name: title, exact: true, checked: true }).waitFor()
      await shows(page.getByLabel('Streak'), '1 done today')
    })
    await check('"Not done yet" hides it', async () => {
      await page.getByLabel('Not done yet').check()
      await rows.nth(1).waitFor()
      same(await page.getByRole('checkbox', { name: title, exact: true }).count(), 0, 'rows for that question:')
    })
    await check('Clearing the tick takes it off today', async () => {
      await page.getByLabel('Not done yet').uncheck()
      await asha.save('/me/items', () => page.getByRole('checkbox', { name: title, exact: true }).click())
      await shows(page.getByLabel('Streak'), 'Do one thing today to keep it.')
    })
  },
}
