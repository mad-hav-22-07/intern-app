import { lacks, Mismatch, same, shows } from '../check'
import type { Feature, Person } from '../visit'

const main = (who: Person) => who.page.getByRole('main')
const row = (who: Person, name: string) => who.page.getByRole('row').filter({ hasText: name })
const press = (who: Person, name: string) => who.page.getByRole('button', { name, exact: true }).click()

async function sendRequest(from: Person, search: string, name: string) {
  await from.go('/friends')
  await from.page.getByLabel('Find a student by name or roll number').fill(search)
  await press(from, `Add ${name}`)
  await shows(from.page.getByRole('main'), 'Request sent')
}

export const friends: Feature = {
  name: 'Friends',
  async run({ check, open }) {
    const [asha, bala, chitra] = await Promise.all([open('asha'), open('bala'), open('chitra')])

    await check('Asha sees Bala’s streak: 2 days, up to yesterday', async () => {
      await asha.go('/friends')
      await shows(row(asha, 'Bala Tester'), '2 days')
    })
    await check('Bala ticks a question, and Asha sees Bala’s streak: 3 days', async () => {
      await bala.go('/questions')
      await bala.save('/me/items', () => bala.page.getByRole('checkbox', { name: /^Done: / }).first().click())
      await asha.page.reload()
      await shows(row(asha, 'Bala Tester'), '3 days')
    })
    await check('Asha opens Bala’s page: 3-day streak, 6 done in the last 7 days, 1 problem solved', async () => {
      await asha.page.getByRole('link', { name: 'Bala Tester' }).click()
      await shows(asha.page.getByRole('heading', { level: 1 }), 'Bala Tester')
      await shows(main(asha), '3 day streak')
      await shows(main(asha), 'Last 7 days 6 done Problems solved 1')
    })
    await check('Their past challenge is there: Asha won 7 to 5, and Bala’s email and CGPA aren’t', async () => {
      await shows(main(asha), /You won You: 7\/8 questions .* Them: 5\/8 questions/)
      await lacks(main(asha), /smail|7\.42/)
    })
    await check('Leaderboard for the week: Asha first with 8, Bala second with 6', async () => {
      await asha.go('/friends?tab=leaderboard')
      await shows(row(asha, 'Asha Tester'), /^1 Asha Tester \(you\).* 8 3 4 days$/)
      await shows(row(asha, 'Bala Tester'), /^2 Bala Tester.* 6 1 3 days$/)
    })
    await check('Leaderboard for problems solved: Asha first with 3', async () => {
      await asha.page.getByLabel('Rank by').selectOption({ label: 'Most problems solved' })
      await shows(main(asha), 'You’re ranked 1 of 2')
    })

    await check('Chitra has no friends yet, so she sees nobody', async () => {
      await chitra.go('/friends')
      await shows(main(chitra), 'Requests you sent')
      await lacks(main(chitra), /streak: |\d days/)
      const board = (await chitra.api('GET', '/friends/leaderboard?range=week')).json<{ name: string }[]>()
      same(board.map((r) => r.name), ['Chitra Tester'], 'only')
    })
    await check('She finds Bala by roll number and sends a request. Bala ignores it', async () => {
      await sendRequest(chitra, 'zz24b102', 'Bala Tester')
      await bala.go('/friends')
      await press(bala, 'Ignore Chitra Tester')
      await main(bala).getByText('Requests for you').waitFor({ state: 'detached' })
      await chitra.page.reload()
      await shows(main(chitra), 'Add a friend')
      const { text } = await chitra.api('GET', '/friends')
      if (text.includes('Bala')) throw new Mismatch('no friendship or request with Bala', text)
    })
    await check('She asks again and Bala accepts: he sees 0 days, because she missed yesterday', async () => {
      await sendRequest(chitra, 'Bala', 'Bala Tester')
      await bala.page.reload()
      await press(bala, 'Accept Chitra Tester')
      await shows(row(bala, 'Chitra Tester'), '0 days')
      await chitra.page.reload()
      await shows(row(chitra, 'Bala Tester'), '3 days')
    })
    await check('A number beside Friends tells Asha of the request that waits for her, until she accepts it', async () => {
      const link = asha.page.getByRole('link', { name: /^Friends/ })
      await asha.go('/')
      await shows(link, '1 friend request')
      await link.click()
      await press(asha, 'Accept Chitra Tester')
      await shows(row(asha, 'Chitra Tester'), '0 days')
      await link.filter({ hasNotText: 'request' }).waitFor()
    })
    await check('Bala removes Chitra, and neither sees the other any more', async () => {
      await bala.page.getByRole('link', { name: 'Chitra Tester' }).click()
      await press(bala, 'Remove friend')
      await bala.page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click()
      await shows(row(bala, 'Asha Tester'), '4 days')
      await lacks(main(bala), 'Chitra Tester')
      await chitra.page.reload()
      await shows(row(chitra, 'Asha Tester'), '4 days')
      await lacks(main(chitra), 'Bala Tester')
    })
  },
}
