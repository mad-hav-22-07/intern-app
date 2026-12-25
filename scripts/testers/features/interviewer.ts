import type { FriendsOverview } from '@shared/contracts/friends'
import { lacks, same, shows } from '../check'
import { fitsEverySize, opensAtTop } from '../fits'
import { TESTERS } from '../people'
import { PHONE, type Feature } from '../visit'
import { isTold, popup } from './challengeStart'

const OPENING = 'You flip a fair coin until you see two heads in a row. What is the expected number of flips?'
const FOLLOW_UP = 'You said “I would say that it takes 4 flips”.'

export const interviewer: Feature = {
  name: 'Mock interviews with the interviewer',
  async run({ check, open }) {
    const asha = await open('asha')
    const { page } = asha
    const main = page.getByRole('main')
    const question = main.getByRole('heading', { level: 2 }).first()
    const box = page.getByRole('textbox')
    const press = (name: string) => page.getByRole('button', { name, exact: true }).click()
    const follow = (name: string) => main.getByRole('link', { name, exact: true }).click()
    const send = async (answer: string) => {
      await box.fill(answer)
      await press('Send answer')
    }

    await check('Before the start, the page says that it goes to Claude and how many are left', async () => {
      await asha.go('/mock-interview?role=quant')
      await shows(main, '2 interviews with Claude left today')
      await follow('Open Probability round')
      await shows(main, 'The interviewer is Claude, an AI model made by Anthropic.')
      await shows(main, '2 interviews left today.')
    })
    await check('The interviewer asks the first question of the round', async () => {
      await press('Start interview')
      await shows(question, OPENING)
      await shows(main, /Question 1 of 3 \d+:\d\d left/)
    })
    await check('A hint helps without the answer, there is one for each question, and this one is free', async () => {
      await press('Give me a hint')
      await shows(main, 'Hint: Think about the moment after the first head.')
      same(await page.getByRole('button', { name: 'Give me a hint' }).count(), 0, 'hint buttons left:')
      await asha.go('/mock-interview')
      await shows(main, '2 interviews with Claude left today')
      await follow('Continue Probability round')
      await shows(main, 'Hint: Think about the moment after the first head.')
    })
    await check('It follows up on her answer, which moves to the side', async () => {
      await send('I would say that it takes 4 flips')
      await shows(main, 'Question 1 of 3, follow-up')
      await shows(question, FOLLOW_UP)
      await shows(page.getByRole('group', { name: 'Earlier' }), `${OPENING} You: I would say that it takes 4 flips`)
      same(await box.inputValue(), '', 'the box is')
    })
    await check('A reply that breaks off loses nothing she typed', async () => {
      await send('Then it restarts [cut off]')
      await shows(page.getByRole('alert'), 'The reply got too long and was cut off.')
      same(await box.inputValue(), 'Then it restarts [cut off]', 'the box still has')
      await shows(question, FOLLOW_UP)
    }, 'reached its length limit')
    await check('Neither does a reload', async () => {
      await box.fill('Then it restarts, so 8?')
      await page.reload()
      await shows(question, FOLLOW_UP)
      same(await box.inputValue(), 'Then it restarts, so 8?', 'the box still has')
      await asha.go('/mock-interview')
      await shows(main, 'Under way, at question 1 of 3')
      await follow('Continue Probability round')
    })
    await check('With the keyboard alone she sends it and can type the next answer at once', async () => {
      await box.focus()
      await page.keyboard.press('ControlOrMeta+Enter')
      await shows(main, 'Question 2 of 3')
      await shows(question, 'Three players take turns')
      await page.keyboard.type('One third [move]')
      same(await box.inputValue(), 'One third [move]', 'the box has')
    })
    await check('Bala challenges her in the middle of it, and only the sidebar says so', async () => {
      const bala = await open('bala')
      const { friends } = (await bala.api('GET', '/friends')).json<FriendsOverview>()
      const opponentId = friends.find((f) => f.name === 'Asha Tester')!.id
      same((await bala.api('POST', '/friends/challenges', { opponentId, examId: 'e3', startsInMins: 0 })).status, 200, 'answer')
      const friendsLink = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /^Friends/ })
      await friendsLink.filter({ hasText: '1 challenge to answer or start' }).waitFor({ timeout: 20_000 })
      // If nothing held it back, the popup would follow the number within a moment.
      await page.waitForTimeout(1500)
      same(await popup(asha).count(), 0, 'popups over the interview:')
    })
    await check('The last answer brings a review: her words, what is wrong and how to fix it', async () => {
      await press('Send answer')
      await shows(main, 'Question 3 of 3')
      await send('A quarter [good] [move]')
      await shows(main, 'Needs work Then it restarts, so 8')
      await shows(main, 'Fix One or two sentences here')
      await shows(main, 'What a good answer has 6 flips. Let E be')
      await shows(main, 'Practise next')
      await shows(page.getByLabel('Streak'), '1 done today')
    })
    await check('Now that she has her review, she is told about the challenge', async () => {
      await isTold(asha)
      await shows(popup(asha), 'Bala Tester challenged you')
      await popup(asha).getByRole('button', { name: 'Decline' }).click()
    })
    await check('She finds the review again in the list, also after a reload', async () => {
      await asha.go('/mock-interview')
      await shows(main, '1 interview with Claude left today')
      await main.getByRole('link', { name: 'Probability round', exact: true }).click()
      await shows(main, 'Needs work Then it restarts, so 8')
    })
    await check('She can end early and still get a review, also when the first try fails', async () => {
      await asha.go('/mock-interview?round=q-market')
      await press('Start interview')
      await send('50 at 60 [move] [busy review]')
      await shows(main, 'Question 2 of 2')
      await press('End interview')
      await shows(page.getByRole('dialog'), 'You get a review of the answer you’ve sent.')
      await press('End and get my review')
      await shows(main, 'Too many interviews are running at once.')
      await shows(main, '50 at 60')
      await press('Get my review')
      await shows(main, 'You ended before the last question')
    }, 'No reply in an interview.')
    await check('Once both are used, the page says so and offers the fixed questions', async () => {
      await asha.go('/mock-interview?round=q-prob')
      await shows(main, 'You’ve used today’s interviews')
      await follow('Use the fixed questions')
      await shows(main, /Question 1 of \d+/)
    })
    await check('On a phone Chitra is interviewed and reads her review', async () => {
      const { page: phone, go } = await open('chitra', PHONE)
      const said = phone.getByRole('main')
      const tap = (name: string) => phone.getByRole('button', { name, exact: true }).tap()
      await go('/mock-interview?round=q-market')
      await tap('Start interview')
      await shows(said, 'Question 1 of 2')
      await fitsEverySize(phone, 'the interview')
      await phone.getByRole('textbox').fill('50 at 60, because I know very little [push]')
      await tap('Send answer')
      await shows(said, 'Question 1 of 2, follow-up')
      await fitsEverySize(phone, 'the interview with something said before')
      await phone.getByRole('textbox').fill('I would widen it after the trade')
      await tap('Send answer')
      await shows(said, 'Question 2 of 2')
      await tap('End interview')
      await tap('End and get my review')
      await shows(said, 'Practise next')
      await opensAtTop(phone, 'Market making')
      await phone.getByText('What was said').first().tap()
      await fitsEverySize(phone, 'the review')
      await go('/mock-interview')
      await shows(said, 'Your reviews')
      await fitsEverySize(phone, 'the list with a review')
      await said.getByRole('link', { name: 'Market making', exact: true }).tap()
      await opensAtTop(phone, 'Market making')
    })
    await check('Bala signs in on the same laptop and sees none of it', async () => {
      await page.evaluate((login) => localStorage.setItem('ipd.login.v1', login), `dev.${TESTERS.bala.roll}`)
      await asha.go('/mock-interview?role=quant')
      await shows(main, 'Rounds for Quant')
      await lacks(main, 'Your reviews')
    })
  },
}
