import type { AttemptSummary } from '@shared/contracts/attempts'
import { same, shows } from '../check'
import { PAPER, QUESTIONS } from '../paper'
import { waitWhenResized, type Feature } from '../visit'

export const twoTabs: Feature = {
  name: 'One paper in two tabs',
  async run({ check, open }) {
    const bala = await open('bala')
    const older = bala.page
    const newer = await older.context().newPage()
    waitWhenResized(newer)
    const [first, second] = [older.getByRole('main'), newer.getByRole('main')]
    const optionA = (tab: typeof first) => tab.locator('button[aria-pressed]').filter({ hasText: /^A/ })
    const tries = async () => (await bala.api('GET', '/attempts')).json<AttemptSummary[]>().filter((a) => a.paperId === 'e4')
    const before = (await tries()).length
    // Both tabs of one window share it.
    await older.clock.install()

    await check('Bala starts a paper, opens it again in a second tab, and the first one follows', async () => {
      await bala.go('/mock-exam?paper=e4&role=consult')
      await older.getByRole('button', { name: 'Start', exact: true }).click()
      await shows(first, `Question 1 of ${QUESTIONS}`)
      await optionA(first).click()
      await newer.goto('/mock-exam?paper=e4&role=consult')
      await shows(second, `1 of ${QUESTIONS} answered`)
      for (let n = 2; n <= 7; n++) {
        await newer.getByRole('button', { name: 'Next' }).click()
        await optionA(second).click()
      }
      await shows(first, `7 of ${QUESTIONS} answered`)
      await shows(first, `Question 1 of ${QUESTIONS}`)
    })
    await check('When the time runs out in both, all seven answers are marked, once', async () => {
      await older.clock.fastForward('21:00')
      await Promise.race([first, second].map((tab) => tab.getByText('questions right').waitFor()))
      const [newest, ...others] = await tries()
      same(others.length, before, 'attempts from before:')
      await bala.go(`/attempts/${newest.id}`)
      await shows(first, 'Not attempted 1')
    })
    await check(`A second ${PAPER} paper handed in from one tab says so in the other`, async () => {
      await bala.go('/mock-exam?paper=e4&role=consult')
      await older.getByRole('button', { name: 'Start', exact: true }).click()
      await optionA(first).click()
      await newer.goto('/mock-exam?paper=e4&role=consult')
      await newer.getByRole('button', { name: 'Submit paper' }).first().click()
      await newer.getByRole('dialog').getByRole('button', { name: 'Submit', exact: true }).click()
      await shows(first, 'This paper was handed in from another tab')
      await shows(second, 'Not attempted 7')
    })
  },
}
