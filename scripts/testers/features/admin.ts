import { same, shows } from '../check'
import type { Feature } from '../visit'

export const admin: Feature = {
  name: 'Admin',
  async run({ check, open }) {
    const [divya, asha] = await Promise.all([open('divya'), open('asha')])
    const { page } = divya
    const main = page.getByRole('main')
    const tab = (name: string) => page.getByRole('tab', { name, exact: true }).click()

    await check('Divya opens Admin and sees the post Bala reported', async () => {
      await divya.go('/')
      await page.getByRole('link', { name: 'Admin' }).click()
      await shows(main, 'I went blank in my first mock interview')
      await shows(main, '1 report: Something else')
    })
    await check('She keeps the post, and the queue is empty', async () => {
      await page.getByRole('button', { name: 'Dismiss reports' }).click()
      await shows(main, 'No open reports')
      await page.reload()
      await shows(main, 'No open reports')
    })
    await check('Competitions: the listings are there to edit', async () => {
      await tab('Competitions')
      await page.getByRole('button', { name: /^Add/ }).waitFor()
    })
    await check('People: 4 students, 1 active today after Asha logs study', async () => {
      await asha.go('/profile')
      await asha.save('/me/activity', () => asha.page.getByRole('button', { name: 'Log study' }).click())
      await tab('People')
      await shows(main, 'Students 4')
      await shows(main, 'Active today 1')
      await shows(main, /Forum posts 2 2 2/)
    })
    await check('Server: requests are counted, with no errors', async () => {
      await tab('Server')
      await shows(main, /Requests [1-9]\d*/)
      await shows(main, 'Errors 0')
    })
    await check('Asha, a normal student, has no Admin link and the page refuses her', async () => {
      same(await asha.page.getByRole('link', { name: 'Admin' }).count(), 0, 'Admin links:')
      await asha.go('/admin')
      await shows(asha.page.getByRole('main'), 'Only admins can open this page')
    })
    await check('The API refuses her as well, on every admin address', async () => {
      const [{ id }] = (await asha.api('GET', '/forum/posts?range=all')).json<{ id: string }[]>()
      const tries = [
        ['GET', '/admin/people'],
        ['GET', '/admin/server?range=hour'],
        ['GET', '/forum/reports'],
        ['POST', `/forum/reports/${id}/dismiss`],
        ['DELETE', '/competitions/anything'],
      ] as const
      for (const [method, path] of tries) same((await asha.api(method, path)).status, 403, `answer to ${method} ${path}`)
    })
  },
}
