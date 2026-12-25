import type { StartedExam } from '@shared/contracts/exams'
import type { Challenge, FriendsOverview } from '@shared/contracts/friends'
import type { Me } from '@shared/contracts/me'
import { eq } from 'drizzle-orm'
import { challenges } from '../../../api/src/db/schema'
import { DAY_MS } from '../../../api/src/limits'
import { lacks, same, shows } from '../check'
import { answerPaper, PAPER, QUESTIONS } from '../paper'
import type { Feature, Person } from '../visit'
import { FIVE_MINUTES, isTold, popup } from './challengeStart'

const LIST = '/friends?tab=challenges'
const main = (who: Person) => who.page.getByRole('main')
const friendsLink = (who: Person) => who.page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /^Friends/ })

async function openPaper(who: Person) {
  await who.go(LIST)
  await who.page.getByRole('link', { name: /^Take the paper: / }).click()
  await who.page.getByRole('button', { name: 'Start', exact: true }).click()
  await shows(main(who), `Question 1 of ${QUESTIONS}`)
}

export const challenge: Feature = {
  name: 'Challenge a friend',
  async run({ check, open, db }) {
    const [asha, bala, chitra] = await Promise.all([open('asha'), open('bala'), open('chitra')])
    const openOne = async (who: Person) =>
      (await who.api('GET', '/friends/challenges')).json<Challenge[]>().find((c) => c.id === id)!
    let id = ''
    const begin = (who: Person) => who.api('POST', '/exams/e4/start', { challengeId: id })

    await check(`Asha challenges Bala to the ${PAPER} paper`, async () => {
      await bala.go('/')
      await shows(main(bala), 'Due soon')
      await asha.go('/friends')
      await asha.page.getByRole('button', { name: 'Challenge Bala Tester' }).click()
      const form = asha.page.getByRole('dialog')
      const first = form.getByLabel('Paper').locator('optgroup').first()
      same(await first.getAttribute('label'), 'SDE', 'the first group of papers:')
      await form.getByLabel('Paper').selectOption({ label: `${PAPER}, 20 min` })
      await form.getByText('In 5 min').click()
      await form.getByRole('button', { name: 'Send challenge' }).click()
      await shows(main(asha), 'Starts 5 min after Bala Tester accepts')
      const sent = (await asha.api('GET', '/friends/challenges')).json<Challenge[]>()
      id = sent.find((c) => c.status === 'pending')!.id
      await asha.go('/')
    })
    await check('Bala is told on Home, where he already was, and Friends in the sidebar shows 1', async () => {
      await isTold(bala)
      await shows(popup(bala), 'Asha Tester challenged you')
      await shows(popup(bala), `${PAPER}, 20 min. Starts 5 min after you accept.`)
      await shows(friendsLink(bala), '1 challenge to answer or start')
    })
    await check('It is shown once: after a reload only the 1 in the sidebar is left', async () => {
      await bala.go('/')
      await shows(friendsLink(bala), '1 challenge to answer or start')
      await lacks(bala.page.locator('body'), 'challenged you')
    })
    await check("Nobody can take it before Bala accepts", async () => {
      same((await begin(asha)).status, 409, 'answer')
    })
    await check('Bala accepts, which starts the five minutes, and neither can start before they are over', async () => {
      await bala.go(LIST)
      await bala.page.getByRole('button', { name: 'Accept', exact: true }).click()
      await shows(bala.page.getByRole('row').filter({ hasText: PAPER }).first(), FIVE_MINUTES)
      await lacks(main(bala), 'Take the paper')
      same((await begin(bala)).status, 409, 'answer')
      await shows(popup(bala), 'You accepted Asha Tester’s challenge')
      await shows(popup(bala), FIVE_MINUTES)
    })
    await check('Asha is told that he accepted, with the same countdown', async () => {
      await isTold(asha)
      await shows(popup(asha), 'Bala Tester accepted your challenge')
      await shows(popup(asha), FIVE_MINUTES)
      await popup(asha).getByRole('button', { name: 'Close' }).click()
    })
    await check('Chitra can’t open their challenge', async () => {
      same((await begin(chitra)).status, 404, 'answer')
    })
    await check('At the start time both get the same questions, without the answers', async () => {
      // Moves the start to now, so that nobody waits five minutes.
      await db.update(challenges).set({ startsAt: new Date(Date.now() - 1000) }).where(eq(challenges.id, id))
      const [hers, his] = [await begin(asha), await begin(bala)]
      same(his.json<StartedExam>().questions, hers.json<StartedExam>().questions, 'Asha’s questions')
      same(/"(answer|explain)"/.test(hers.text), false, 'answers sent with the questions:')
      await Promise.all([openPaper(asha), openPaper(bala)])
    })
    await check('Chitra challenges Asha in the middle of the paper, and nothing pops up until it is over', async () => {
      await chitra.go('/')
      const [request] = (await asha.api('GET', '/friends')).json<FriendsOverview>().incoming
      await asha.api('POST', `/friends/requests/${request.id}/accept`)
      const { friends } = (await chitra.api('GET', '/friends')).json<FriendsOverview>()
      await chitra.api('POST', '/friends/challenges', { opponentId: friends[0].id, examId: 'e3', startsInMins: 0 })
      await friendsLink(asha).filter({ hasText: '2 challenges to answer or start' }).waitFor({ timeout: 20_000 })
      same(await popup(asha).count(), 0, 'popups over the paper:')
    })
    await check('Asha gets 8 out of 8 on a consulting paper while preparing for SDE, and is told to wait for Bala', async () => {
      await shows(asha.page.getByRole('button', { name: /^Preparing for/ }), 'SDE')
      await answerPaper(asha.page, 8)
      await shows(main(asha), '8/8')
      await shows(main(asha), 'Waiting for Bala Tester to finish')
    })
    await check('Now she is told about Chitra, declines, and Chitra hears of it', async () => {
      await isTold(asha)
      await shows(popup(asha), 'Chitra Tester challenged you')
      await popup(asha).getByRole('button', { name: 'Decline' }).click()
      await isTold(chitra)
      await shows(popup(chitra), 'Asha Tester declined your challenge')
    })
    await check('Bala can’t see her score, her answers or the right ones until he has finished', async () => {
      same((await openOne(bala)).theirs, null, 'Asha’s score:')
      same((await bala.api('GET', `/attempts/${id}`)).status, 404, 'answer')
    })
    await check('Bala gets 3 out of 8, and Asha won', async () => {
      await answerPaper(bala.page, 3)
      await shows(main(bala), 'You: 3/8 questions')
      await shows(main(bala), 'Asha Tester: 8/8 questions')
      await shows(main(bala), 'Asha Tester won')
    })
    await check('Asha’s result page, still open, fills in his score by itself', async () => {
      await main(asha).getByText('Bala Tester: 3/8 questions').waitFor({ timeout: 20_000 })
      await shows(main(asha), 'You won')
    })
    await check('Both lists show the same result', async () => {
      const result = (who: Person) => who.page.getByRole('row').filter({ hasText: '8/8' })
      await Promise.all([asha.go(LIST), bala.go(LIST)])
      await shows(result(asha), /You won You: 8\/8 .* Them: 3\/8/)
      await shows(result(bala), /Asha Tester won You: 3\/8 .* Them: 8\/8/)
    })
    await check('Each reviews their own answers from the list, and Chitra gets neither', async () => {
      const review = async (who: Person, mine: string) => {
        await who.page.getByRole('row').filter({ hasText: '8/8' }).getByRole('link', { name: /^Review/ }).click()
        await shows(main(who), mine)
        await shows(main(who), 'Question review')
      }
      await Promise.all([review(asha, 'Correct 8 Wrong 0 Not attempted 0'), review(bala, 'Correct 3 Wrong 1 Not attempted 4')])
      same((await chitra.api('GET', `/attempts/${id}`)).status, 404, 'answer')
      await Promise.all([asha.go(LIST), bala.go(LIST)])
    })
    await check('A challenge from before answers were saved shows its questions, and says what is missing', async () => {
      await asha.page.getByRole('row').filter({ hasText: '7/8' }).getByRole('link', { name: /^Review/ }).click()
      await shows(main(asha), 'We have your score, but not what you picked')
      same(await main(asha).getByRole('list').last().getByRole('listitem').count(), QUESTIONS, 'questions:')
      await asha.go(LIST)
    })
    await check('It is on Bala’s page too, and can’t be taken again', async () => {
      await asha.page.getByRole('link', { name: 'Bala Tester' }).first().click()
      await shows(main(asha), /You won You: 8\/8/)
      await lacks(main(asha), 'Take the paper')
      same((await begin(bala)).status, 409, 'answer')
    })
    await check('A challenge from before, with a fixed time, still shows its day and time and can be accepted', async () => {
      const { friends } = (await asha.api('GET', '/friends')).json<FriendsOverview>()
      const them = friends.find((f) => f.name === 'Bala Tester')!.id
      const me = (await asha.api('GET', '/me')).json<Me>().profile.id
      const startsAt = new Date(Date.now() + DAY_MS)
      await db.insert(challenges).values({ challengerId: me, opponentId: them, examId: 'e3', startsAt })
      await bala.go(LIST)
      const row = bala.page.getByRole('row').filter({ hasText: 'Starts tomorrow, ' })
      await row.getByRole('button', { name: 'Accept', exact: true }).click()
      await row.getByRole('link', { name: /^Go to start page/ }).waitFor()
    })
  },
}
