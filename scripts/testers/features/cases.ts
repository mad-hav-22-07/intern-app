import { same, shows } from '../check'
import type { Feature } from '../visit'

const CASE = '/practice/case/pc-chai-on-campus'
const WRITTEN = 'Split by students, staff and visitors.'

export const cases: Feature = {
  name: 'Practice cases',
  async run({ check, open }) {
    const [asha, bala] = await Promise.all([open('asha'), open('bala')])
    const { page } = asha
    const main = page.getByRole('main')
    const answer = page.getByRole('textbox', { name: 'Your structure and answer' })
    const show = page.getByRole('button', { name: /^Show a good answer to question/ })
    const hide = page.getByRole('button', { name: /^Hide the answer to question/ })
    const solution = page.getByRole('heading', { name: 'Worked solution' })
    const tick = page.getByRole('checkbox', { name: /^I have worked through this case/ })

    await check('Asha opens a case from the list, with no question or solution showing', async () => {
      await asha.go('/practice?type=cases')
      await main.getByRole('link', { name: 'Tea and coffee on campus', exact: true }).click()
      await shows(page.getByRole('heading', { level: 1 }), 'Tea and coffee on campus')
      same(await show.count(), 0, 'questions open:')
      same(await solution.count(), 0, 'solutions open:')
    })
    await check('Each question opens with its answer hidden until she asks', async () => {
      await answer.fill(WRITTEN)
      await page.getByRole('button', { name: /^Open question 1 of/ }).click()
      await show.waitFor()
      same(await hide.count(), 0, 'answers showing:')
      await show.click()
      await hide.waitFor()
    })
    await check('The worked solution comes after the last question', async () => {
      const next = page.getByRole('button', { name: /^Open question/ })
      while (await next.count()) await next.click()
      same(await solution.count(), 0, 'solutions open:')
      await page.getByRole('button', { name: 'Show the worked solution' }).click()
      await solution.waitFor()
    })
    await check('Her tick and what she wrote are still there after a reload, and count toward today', async () => {
      await asha.save('/me/items', () => tick.click())
      await page.reload()
      await answer.waitFor()
      same(await answer.inputValue(), WRITTEN, 'what she wrote:')
      same(await tick.getAttribute('aria-checked'), 'true', 'ticked:')
      await shows(page.getByLabel('Streak'), '5-day streak')
    })
    await check("Bala doesn't see what she wrote, or her tick", async () => {
      await bala.go(CASE)
      const his = bala.page.getByRole('textbox', { name: 'Your structure and answer' })
      await his.waitFor()
      same(await his.inputValue(), '', 'his answer box:')
      same(await bala.page.getByRole('checkbox', { name: /^I have worked/ }).count(), 0, 'ticks showing:')
    })
  },
}
