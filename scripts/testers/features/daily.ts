import { same, shows, textOf } from '../check'
import type { Feature, Person } from '../visit'

const main = (who: Person) => who.page.getByRole('main')

export const daily: Feature = {
  name: 'Today’s challenge',
  async run({ check, open }) {
    const [asha, bala] = await Promise.all([open('asha'), open('bala')])
    const title = (who: Person) => who.page.getByRole('main').getByRole('heading', { level: 2 }).first()

    await check('Asha and Bala, who both picked SDE, get the same question today', async () => {
      await Promise.all([asha.go('/daily?role=sde'), bala.go('/daily?role=sde')])
      await Promise.all([title(asha).waitFor(), title(bala).waitFor()])
      same(await textOf(title(bala)), await textOf(title(asha)), 'Asha’s question')
    })
    await check('Asha does it, and it counts toward today', async () => {
      const markDone = asha.page.getByRole('button', { name: 'Mark as done' })
      const questions = main(asha).getByRole('list').getByRole('listitem').filter({ has: asha.page.getByRole('button') })
      await markDone.or(asha.page.getByText(/^0 of \d+ answered$/)).waitFor()
      // Some days have one task, and some have a few questions to answer.
      await asha.save('/me/items', async () => {
        if (await markDone.isVisible()) return markDone.click()
        for (const question of await questions.all()) await question.getByRole('button').first().click()
      })
      await shows(main(asha), 'Done. Counted toward today.')
    })
    await check('Her streak goes from 4 to 5 days, and it is still done after a reload', async () => {
      await asha.page.reload()
      await shows(main(asha), 'Done. Counted toward today.')
      await shows(asha.page.getByLabel('Streak'), '5-day streak')
    })
    await check('It is not done for Bala', async () => {
      await bala.page.reload()
      await title(bala).waitFor()
      await shows(bala.page.getByLabel('Streak'), 'Do one thing today to keep it.')
      same((await bala.api('GET', '/me')).json<{ items: { daily: string[] } }>().items.daily, [], 'daily challenges done')
    })
  },
}
