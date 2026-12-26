import { randomUUID } from 'node:crypto'
import { lacks, same, shows } from '../check'
import { PHONE, type Feature } from '../visit'

/** Runs instead of the checks of mock interviews while `INTERVIEWS_OPEN` is false. The test of the live site runs it too. */
export const closedInterviews: Feature = {
  name: 'Mock interviews, while closed',
  async run({ check, open }) {
    const bala = await open('bala')
    const onPhone = await open('bala', PHONE)

    await check('On a laptop and a phone their old addresses lead to Home, and neither it nor the menu names them', async () => {
      for (const { page, go } of [bala, onPhone]) {
        for (const path of ['/mock-interview', '/mock-interview?tab=questions', '/mock-interview?round=q-prob&fixed=1']) {
          await go(path)
          await page.getByRole('link', { name: /^(Answer today’s question|Look at it again)$/ }).waitFor()
          same(new URL(page.url()).pathname, '/', 'address')
        }
        if (page === onPhone.page) await page.getByRole('button', { name: /^Menu/ }).tap()
        await shows(page.getByRole('navigation', { name: 'Main' }), 'Mock exams')
        await lacks(page.locator('body'), /mock interview|exam or interview/i)
      }
    })
    await check('The API refuses to start one, take an answer, give a hint or write a review, so nothing reaches Claude', async () => {
      const exchanges = [{ asked: 'How many flips?', hint: null, answer: 'Four' }]
      const id = randomUUID()
      for (const [path, body] of [
        ['', { roundId: 'q-prob', role: 'quant' }],
        [`/${id}/turns`, { exchanges }],
        [`/${id}/hint`, { exchanges, asked: 'Why four?' }],
        [`/${id}/review`, { exchanges }],
      ] as const) {
        const reply = await bala.api('POST', `/interviews${path}`, body)
        same([reply.status, reply.json<{ error: { code: string } }>().error.code], [403, 'interview_closed'], `answer to ${path || 'a start'}`)
      }
    })
  },
}
