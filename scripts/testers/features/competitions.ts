import { readFile } from 'node:fs/promises'
import { indiaDay } from '../../../api/src/day'
import { DAY_MS } from '../../../api/src/limits'
import { gone, lacks, Mismatch, same, shows } from '../check'
import { misfits } from '../fits'
import { OUTSIDE_CONTEST, PHONE, type Feature } from '../visit'

const TITLE = 'Tester case competition'
const EDITED = 'Tester case competition, round two'

export const competitions: Feature = {
  name: 'Competitions',
  async run({ check, open }) {
    const [asha, divya] = await Promise.all([open('asha'), open('divya')])
    const { page } = asha
    const main = page.getByRole('main')
    const day = indiaDay(new Date(Date.now() + 5 * DAY_MS))
    const calendar = page.getByRole('region', { name: 'My calendar' })

    await check('Divya, an admin, adds a competition', async () => {
      await divya.go('/admin')
      await divya.page.getByRole('tab', { name: 'Competitions' }).click()
      await divya.page.getByRole('button', { name: /^Add/ }).click()
      const form = divya.page.getByRole('dialog')
      await form.getByLabel('Name').fill(TITLE)
      await form.getByLabel('Official page').fill('https://example.com/case')
      await form.getByLabel('Organiser').fill('Tester club')
      await form.getByLabel('Date and time (IST)').fill(`${day}T18:30`)
      await form.getByRole('checkbox', { name: 'SDE' }).check()
      await form.getByRole('button', { name: 'Add', exact: true }).click()
      await shows(divya.page.getByRole('main'), TITLE)
    })
    await check('Asha sees it, along with a contest from Codeforces (a made-up one here)', async () => {
      await asha.go('/competitions')
      await shows(main, TITLE)
      await shows(main, OUTSIDE_CONTEST)
    })
    await check('She adds it to her calendar, and it is still there after a reload', async () => {
      await asha.save('/me/items', () => page.getByRole('button', { name: `Add ${TITLE} to my calendar` }).click())
      await page.reload()
      await shows(calendar, '1 saved')
      await shows(calendar, TITLE)
      await lacks(calendar, OUTSIDE_CONTEST)
    })
    await check('Picking its day in the month leaves only that day in the list', async () => {
      const inMonth = calendar.getByRole('button', { name: new RegExp(`^${Number(day.slice(8))}, .* 1 on your calendar`) })
      if (!(await inMonth.isVisible())) await calendar.getByRole('button', { name: 'Next month' }).click()
      await inMonth.click()
      await gone(main.getByRole('link', { name: OUTSIDE_CONTEST }), 'contests on other days')
      await main.getByRole('link', { name: TITLE, exact: true }).waitFor()
      await page.getByRole('button', { name: / only$/ }).click()
      await main.getByRole('link', { name: OUTSIDE_CONTEST }).waitFor()
    })
    await check('Another role shows its own competitions, and "All roles" shows both', async () => {
      await page.getByLabel('Role', { exact: true }).selectOption('Consulting')
      await gone(main.getByRole('link', { name: TITLE, exact: true }), 'SDE competitions')
      await page.getByLabel('Role', { exact: true }).selectOption('All roles')
      await main.getByRole('link', { name: TITLE, exact: true }).waitFor()
    })
    await check('The calendar file has the right name and time', async () => {
      const [file] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: 'Download .ics' }).click(),
      ])
      const text = await readFile(await file.path(), 'utf8')
      // 6:30 pm in India is 1:00 pm UTC, and a deadline is the half hour that ends at it.
      const ends = `DTEND:${day.replaceAll('-', '')}T130000Z`
      if (!text.includes(TITLE) || !text.includes(ends)) throw new Mismatch(`"${TITLE}" with ${ends}`, text, page)
    })
    await check('With Codeforces and LeetCode blocked, ours still show and the page says what is missing', async () => {
      await page.route(/codeforces\.com/, (route) => route.abort())
      await page.evaluate(() => sessionStorage.clear())
      await page.reload()
      await shows(main, 'Codeforces contests didn’t load')
      await shows(main, 'LeetCode’s list didn’t load')
      await main.getByRole('link', { name: TITLE, exact: true }).waitFor()
      await lacks(main, OUTSIDE_CONTEST)
      await page.unroute(/codeforces\.com/)
    })
    await check('Divya renames it, and Asha’s calendar follows', async () => {
      await divya.page.getByRole('button', { name: `Edit ${TITLE}` }).click()
      await divya.page.getByRole('dialog').getByLabel('Name').fill(EDITED)
      await divya.page.getByRole('button', { name: 'Save changes' }).click()
      await shows(divya.page.getByRole('main'), EDITED)
      await page.reload()
      await shows(calendar, EDITED)
    })
    await check('Divya removes it, and Asha no longer sees it', async () => {
      await divya.page.getByRole('button', { name: `Remove ${EDITED}` }).click()
      await divya.save('/competitions', () =>
        divya.page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click(),
      )
      await asha.go('/competitions')
      await shows(main, OUTSIDE_CONTEST)
      await lacks(main, TITLE)
    })
    await check('On a phone the calendar has a tab, and picking a day there shows that day in the list', async () => {
      const { page: phone, go, save } = await open('bala', PHONE)
      const list = phone.getByRole('main').getByRole('link', { name: OUTSIDE_CONTEST, exact: true })
      await go('/competitions?profile=all')
      await save('/me/items', () => phone.getByRole('button', { name: `Add ${OUTSIDE_CONTEST} to my calendar` }).tap())
      await phone.getByRole('tab', { name: /^My calendar ?1$/ }).tap()
      const mine = phone.getByRole('region', { name: 'My calendar' })
      await shows(mine, OUTSIDE_CONTEST)
      same(await misfits(phone), [], 'what is wrong with the calendar:')
      const inMonth = mine.getByRole('button', { name: /[1-9] on your calendar$/ })
      if (!(await inMonth.count())) await mine.getByRole('button', { name: 'Next month' }).tap()
      await inMonth.tap()
      await list.waitFor()
      await phone.getByRole('button', { name: / only$/ }).tap()
      await phone.getByRole('tab', { name: /^My calendar ?1$/ }).tap()
      await mine.getByRole('button', { name: `Remove ${OUTSIDE_CONTEST} from my calendar` }).tap()
      await shows(mine, 'Press Add next to a competition')
    })
  },
}
