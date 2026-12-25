import type { Challenge } from '@shared/contracts/friends'
import { eq } from 'drizzle-orm'
import { challenges } from '../../../api/src/db/schema'
import { lacks, Mismatch, same, shows, textOf } from '../check'
import type { Feature, Person } from '../visit'

const main = (who: Person) => who.page.getByRole('main')
export const popup = (who: Person) => who.page.getByRole('region', { name: 'Challenges' })

/** An open page hears of something new within 10 seconds. */
const NEWS_MS = 20_000
export const isTold = (who: Person) => popup(who).waitFor({ timeout: NEWS_MS })

/** In 5 min, a moment after it was accepted. */
export const FIVE_MINUTES = /Starts in (5:00|4:\d\d)/

const timer = (who: Person) => who.page.getByRole('timer')
const startButton = (who: Person) => who.page.getByRole('button', { name: 'Start', exact: true })
const inSeconds = (clock: string) => clock.split(':').reduce((sum, part) => sum * 60 + Number(part), 0)

/** Two students in two browsers at once. Run on the live site too. */
export const challengeStart: Feature = {
  name: 'Starting a challenge together',
  async run({ check, open, db }) {
    const [asha, bala] = await Promise.all([open('asha'), open('bala')])
    const form = asha.page.getByRole('dialog')

    await check('From Mock exams, Asha challenges Bala to start now, with no date or time to fill in', async () => {
      await bala.go('/')
      await shows(main(bala), 'Due soon')
      await asha.go('/mock-exam')
      await asha.page.getByRole('link', { name: 'Challenge a friend to CS fundamentals' }).click()
      same(await form.getByRole('radio', { name: 'Now' }).isChecked(), true, 'Now is already chosen:')
      same(await form.locator('input:not([type=radio])').count(), 0, 'other fields to fill in:')
      await shows(form, 'Starts when Bala Tester accepts. You then each have 24 hours to take it.')
      await form.getByRole('button', { name: 'Send challenge' }).click()
      await shows(main(asha), 'Starts when Bala Tester accepts')
    })
    await check('Bala is told on Home, accepts there, and lands on the start page with the start button', async () => {
      await isTold(bala)
      await shows(popup(bala), 'Asha Tester challenged you')
      await popup(bala).getByRole('button', { name: 'Accept' }).click()
      await startButton(bala).waitFor()
      await shows(main(bala), '24 h left to start')
    })
    await check('The start button appears on Asha’s page by itself, with no popup over it', async () => {
      await startButton(asha).waitFor({ timeout: NEWS_MS })
      same(await popup(asha).count(), 0, 'popups:')
    })

    await check('From his page, she challenges him again, to start 5 minutes after he accepts', async () => {
      await asha.go('/friends')
      await asha.page.getByRole('link', { name: 'Bala Tester' }).first().click()
      await asha.page.getByRole('button', { name: 'Challenge', exact: true }).click()
      await form.getByText('In 5 min').click()
      await shows(form, 'Starts 5 min after Bala Tester accepts.')
      await form.getByRole('button', { name: 'Send challenge' }).click()
      await shows(main(asha), 'Starts 5 min after Bala Tester accepts')
    })
    const sent = (await asha.api('GET', '/friends/challenges')).json<Challenge[]>().find((c) => c.status === 'pending')!

    await check('Bala is told again. He accepts, and both count down from 5:00 together', async () => {
      await isTold(bala)
      await shows(popup(bala), 'Starts 5 min after you accept')
      await popup(bala).getByRole('button', { name: 'Accept' }).click()
      await shows(popup(bala), FIVE_MINUTES)
      await popup(bala).getByRole('link', { name: 'Go to the start page' }).click()
      await Promise.all([timer(asha).waitFor({ timeout: NEWS_MS }), timer(bala).waitFor()])
      const [hers, his] = (await Promise.all([textOf(timer(asha)), textOf(timer(bala))])).map(inSeconds)
      if (Math.abs(hers - his) > 1) throw new Mismatch('the same countdown on both pages', `${hers} and ${his} seconds`)
      if (his > 300 || his < 240) throw new Mismatch('a little under 5 minutes', `${his} seconds`)
    })
    await check('Neither has a start button or can start before it is over', async () => {
      same((await startButton(asha).count()) + (await startButton(bala).count()), 0, 'start buttons:')
      for (const who of [asha, bala]) {
        same((await who.api('POST', `/exams/${sent.examId}/start`, { challengeId: sent.id })).status, 409, 'answer')
      }
    })
    await check('When it ends, the start button appears for both at the same moment', async () => {
      // Leaves 20 seconds, so that nobody waits five minutes and both pages hear of it before the end.
      await db.update(challenges).set({ startsAt: new Date(Date.now() + 20_000) }).where(eq(challenges.id, sent.id))
      const [hers, his] = await Promise.all(
        [asha, bala].map(async (who) => {
          await startButton(who).waitFor({ timeout: 40_000 })
          return Date.now()
        }),
      )
      if (Math.abs(hers - his) > 1500) throw new Mismatch('less than 1.5 seconds between them', `${Math.abs(hers - his)} ms`)
      await Promise.all([lacks(main(asha), 'Starts in'), lacks(main(bala), 'Starts in')])
    })
    await check('Both start, and get the same first question', async () => {
      const [hers, his] = await Promise.all(
        [asha, bala].map(async (who) => {
          await startButton(who).click()
          await shows(main(who), 'Question 1 of')
          return (await textOf(main(who))).split('Question 1 of')[1]
        }),
      )
      same(his.slice(0, 80), hers.slice(0, 80), 'Asha’s question')
    })
  },
}
