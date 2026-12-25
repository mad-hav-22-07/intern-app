import { lacks, same, shows } from '../check'
import { openInterviewer } from '../interviewer'
import { TESTERS } from '../people'
import type { Feature } from '../visit'

const OPENING = 'You flip a fair coin until you see two heads in a row. What is the expected number of flips?'

export const interviewer: Feature = {
  name: 'Mock interviews with the interviewer',
  async run({ check, open }) {
    const standIn = await openInterviewer()
    const asha = await open('asha')
    const { page } = asha
    await standIn.answer(page)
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
    await check('A hint helps without the answer, and there is one for each question', async () => {
      await press('Give me a hint')
      await shows(main, 'Hint: Think about')
      same(await page.getByRole('button', { name: 'Give me a hint' }).count(), 0, 'hint buttons left:')
    })
    await check('It follows up on her answer, which moves to the side', async () => {
      await send('I would say 4 flips.')
      await shows(main, 'Question 1 of 3, follow-up')
      await shows(question, 'You said that as if it were settled.')
      await shows(page.getByRole('group', { name: 'Earlier' }), `${OPENING} You: I would say 4 flips.`)
      same(await box.inputValue(), '', 'the box is')
    })
    await check('A reply that breaks off loses nothing she typed', async () => {
      await send('Then it restarts [halfway]')
      await shows(page.getByRole('alert'), 'broke off')
      same(await box.inputValue(), 'Then it restarts [halfway]', 'the box still has')
      await shows(question, 'You said that as if it were settled.')
    })
    await check('Neither does a reload', async () => {
      await box.fill('Then it restarts, so 8?')
      await page.reload()
      await shows(question, 'You said that as if it were settled.')
      same(await box.inputValue(), 'Then it restarts, so 8?', 'the box still has')
      await asha.go('/mock-interview')
      await shows(main, 'Under way, at question 1 of 3')
      await follow('Continue Probability round')
    })
    await check('With the keyboard alone she sends it and can type the next answer at once', async () => {
      await box.focus()
      await page.keyboard.press('ControlOrMeta+Enter')
      await shows(main, 'Question 2 of 3')
      await shows(question, 'Three players draw from a shuffled deck')
      await page.keyboard.type('One third [enough]')
      same(await box.inputValue(), 'One third [enough]', 'the box has')
    })
    await check('The last answer brings a review: her words, what is wrong and how to fix it', async () => {
      await press('Send answer')
      await shows(main, 'Question 3 of 3')
      await send('A quarter [enough]')
      await shows(main, 'Needs work I would say 4 flips.')
      await shows(main, 'Fix Name what you start from')
      await shows(main, 'What a good answer has')
      await shows(main, 'Practise next')
      await shows(page.getByLabel('Streak'), '1 done today')
    })
    await check('She finds the review again in the list, also after a reload', async () => {
      await asha.go('/mock-interview')
      await shows(main, '1 interview with Claude left today')
      await main.getByRole('link', { name: 'Probability round', exact: true }).click()
      await shows(main, 'Fix Name what you start from')
    })
    await check('She can end early and still get a review, also when the first try fails', async () => {
      await asha.go('/mock-interview?round=q-market')
      await press('Start interview')
      await send('50 at 60 [enough]')
      await shows(main, 'Question 2 of 2')
      await press('End interview')
      await shows(page.getByRole('dialog'), 'You get a review of the answer you’ve sent.')
      standIn.state.failReviews = 1
      await press('End and get my review')
      await shows(main, 'The interviewer is busy right now.')
      await shows(main, '50 at 60')
      await press('Get my review')
      await shows(main, 'You ended before the last question')
    })
    await check('Once both are used, and when it is off, the page says so and offers the fixed questions', async () => {
      await asha.go('/mock-interview?round=q-prob')
      await shows(main, 'You’ve used today’s interviews')
      standIn.state.on = false
      await page.reload()
      await shows(main, 'The interviewer isn’t switched on')
      await follow('Use the fixed questions')
      await shows(main, /Question 1 of \d+/)
    })
    await check('Bala signs in on the same laptop and sees none of it', async () => {
      await page.evaluate((login) => localStorage.setItem('ipd.login.v1', login), `dev.${TESTERS.bala.roll}`)
      await asha.go('/mock-interview?role=quant')
      await shows(main, 'Rounds for Quant')
      await lacks(main, 'Your reviews')
    })
    standIn.close()
  },
}
