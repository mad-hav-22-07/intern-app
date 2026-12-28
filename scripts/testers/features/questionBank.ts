import { gone, same, shows } from '../check'
import type { Feature } from '../visit'

export const questionBank: Feature = {
  name: 'Question bank',
  async run({ check, open }) {
    const asha = await open('asha')
    const { page } = asha
    const main = page.getByRole('main')
    const rows = main.getByRole('checkbox', { name: /^Done: / })
    const topic = (name: RegExp) => page.getByRole('navigation', { name: 'Topics' }).getByRole('link', { name })
    const filter = (label: string) => page.getByLabel(label, { exact: true })
    const count = page.getByText(/^\d+ of \d+ done$/).first()
    const section = main.getByRole('heading', { level: 3 })
    let title = ''

    await check('Asha sees questions for her first role, starting with its first topic', async () => {
      await asha.go('/questions')
      await shows(page.getByRole('main'), 'Questions for SDE on other sites')
      await shows(count, /^0 of [1-9]\d* done/)
      await shows(main.getByRole('heading', { level: 2 }), 'Arrays')
    })
    await check('Filtering by Hard shows only hard ones', async () => {
      await topic(/^Graphs/).click()
      await filter('Difficulty').selectOption('Hard')
      await gone(section.filter({ hasNotText: 'Hard' }), 'headings other than Hard')
      await rows.first().waitFor()
    })
    await check('The link keeps the topic and the filter', async () => {
      await page.reload()
      await shows(main.getByRole('heading', { level: 2 }), 'Graphs')
      await gone(section.filter({ hasNotText: 'Hard' }), 'headings other than Hard')
    })
    await check('Searching for words nobody used finds nothing, and says so', async () => {
      await filter('Search questions').fill('zebra umbrella')
      await shows(main, 'No question matches')
      await page.getByRole('button', { name: 'Clear filters' }).click()
      await rows.first().waitFor()
    })
    await check('Debugging has the projects with bugs to fix', async () => {
      await topic(/^Debugging/).click()
      await shows(main, 'Fix three reported bugs in a Java school system')
      await asha.go('/questions')
    })
    await check('She ticks a question, and the tick is still there after a reload', async () => {
      const box = rows.first()
      title = (await box.getAttribute('aria-label'))!
      await asha.save('/me/items', () => box.click())
      await page.reload()
      await page.getByRole('checkbox', { name: title, exact: true, checked: true }).waitFor()
      await shows(page.getByLabel('Streak'), '1 done today')
    })
    await check('"Not done yet" hides it', async () => {
      await page.getByLabel('Not done yet').check()
      await rows.first().waitFor()
      same(await page.getByRole('checkbox', { name: title, exact: true }).count(), 0, 'rows for that question:')
    })
    await check('Clearing the tick takes it off today', async () => {
      await page.getByLabel('Not done yet').uncheck()
      await asha.save('/me/items', () => page.getByRole('checkbox', { name: title, exact: true }).click())
      await shows(page.getByLabel('Streak'), 'Do one thing today to keep it.')
    })
    await check('For Quant, picking Medium shows a medium question at once, and its tick reaches a second tab', async () => {
      await asha.go('/questions?role=quant')
      await filter('Difficulty').selectOption('Medium')
      await gone(section.filter({ hasNotText: 'Medium' }), 'headings other than Medium')
      title = (await rows.first().getAttribute('aria-label'))!
      const second = await page.context().newPage()
      await second.goto('/questions?role=quant&difficulty=Medium')
      const there = second.getByRole('checkbox', { name: title, exact: true })
      same(await there.isChecked(), false, 'ticked in the second tab:')
      await asha.save('/me/items', () => rows.first().click())
      // Chrome says this when she comes back to a tab. A tab opened by a script never loses focus.
      await second.evaluate("window.dispatchEvent(new Event('focus'))")
      await second.getByRole('checkbox', { name: title, exact: true, checked: true }).waitFor()
      await second.close()
    })
    await check('Searching for "medium" finds the same ones', async () => {
      await filter('Difficulty').selectOption('')
      await filter('Search questions').fill('medium probability')
      await gone(section.filter({ hasNotText: 'Medium' }).filter({ hasNotText: 'Probability' }), 'other headings')
      await page.getByRole('checkbox', { name: title, exact: true, checked: true }).waitFor()
    })
    await check('A tick that can’t be saved is undone, and she is told', async () => {
      await page.route('**/api/me/items', (route) => route.abort())
      const box = page.getByRole('checkbox', { name: (await rows.nth(1).getAttribute('aria-label'))!, exact: true })
      await box.click()
      await shows(page.getByRole('alert'), 'A change wasn’t saved, so it was undone')
      same(await box.isChecked(), false, 'still ticked:')
      await page.unroute('**/api/me/items')
    })
  },
}
