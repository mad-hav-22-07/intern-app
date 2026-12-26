import { lacks, Mismatch, same, shows, textOf } from '../check'
import { fitsEverySize } from '../fits'
import { PHONE, type Feature } from '../visit'

export const mockInterview: Feature = {
  name: 'Mock interviews with fixed questions',
  async run({ check, open }) {
    const asha = await open('asha')
    const { page } = asha
    const main = page.getByRole('main')
    const question = main.getByRole('heading', { level: 2 }).first()
    const title = page.getByRole('heading', { level: 1 })
    const press = (name: string) => page.getByRole('button', { name, exact: true }).click()
    const follow = (name: string) => main.getByRole('link', { name, exact: true }).click()

    /** Works the same whether or not there is an interviewer. */
    const startFixed = async (name: string) => {
      await follow(`Open ${name}`)
      await follow('Use the fixed questions')
    }

    await check('Asha starts the DSA round with its fixed questions', async () => {
      await asha.go('/mock-interview')
      await startFixed('DSA round')
      await shows(main, /Question 1 of \d+ \d+:\d\d left/)
    })
    await check('Leaving with something written asks first', async () => {
      await page.getByRole('textbox').fill('Answer 1 from Asha')
      await main.getByRole('link', { name: 'Mock interviews' }).click()
      await shows(page.getByRole('dialog'), 'Your answers will be lost.')
      await press('Stay')
    })
    await check('A reload loses nothing of it', async () => {
      await page.reload()
      await shows(main, /Question 1 of \d+ \d+:\d\d left/)
      same(await page.getByRole('textbox').inputValue(), 'Answer 1 from Asha', 'the box is')
    })
    /** Answers every question, and returns what was asked. */
    async function finish() {
      await shows(main, /Question 1 of \d+/)
      const asked: string[] = []
      const last = page.getByRole('button', { name: 'Finish round' })
      for (let isLast = false; !isLast; ) {
        asked.push(await textOf(question))
        await page.getByRole('textbox').fill(`Answer ${asked.length} from Asha`)
        isLast = await last.isVisible()
        await press(isLast ? 'Finish round' : 'Next question')
      }
      await shows(title, 'Round finished')
      await shows(main, 'Answer 1 from Asha')
      await shows(main, `Answer ${asked.length} from Asha`)
      return asked
    }
    await check('She answers every question and reads her answers back', async () => void (await finish()))
    await check('The round counts toward today', async () => {
      await shows(page.getByLabel('Streak'), '1 done today')
    })

    /** The answers of a finished project round. Each has a question, its follow-up and the note beside them. */
    const blocks = main.locator('.grid').filter({ hasText: 'What a good answer contains' })
    let first: string[] = []
    await check('She starts the round on her own projects, and sees what to cover only when she asks', async () => {
      await follow('Choose another round')
      await startFixed('Your projects')
      await shows(main, 'Question 1 of 5')
      const show = page.getByRole('button', { name: 'Show what to cover' })
      await show.click()
      await page.getByRole('button', { name: 'Hide what to cover' }).click()
      await show.waitFor()
    })
    await check('A question that doesn’t fit her project can be swapped', async () => {
      const before = await textOf(question)
      await press('Ask something else')
      await shows(main, 'Question 1 of 5')
      if ((await textOf(question)) === before) throw new Mismatch('another question', before, page)
    })
    await check('Five questions and their follow-ups end with what a good answer contains, and no mark', async () => {
      first = await finish()
      await shows(main, 'Nobody marks this.')
      same(await blocks.count(), 5, 'questions with notes beside them:')
      for (let n = 0; n < 5; n++) {
        await shows(blocks.nth(n), first[2 * n])
        await shows(blocks.nth(n), first[2 * n + 1])
        await shows(blocks.nth(n), `Answer ${2 * n + 2} from Asha`)
        await shows(blocks.nth(n), /What a good answer contains [A-Z].+\.$/)
      }
    })
    await check('The next round asks different questions', async () => {
      await follow('Choose another round')
      await startFixed('Your projects')
      const repeated = (await finish()).filter((q) => first.includes(q))
      same(repeated, [], 'repeated questions:')
    })
    await check('She can read the questions by kind without starting a round', async () => {
      await follow('Choose another round')
      await page.getByRole('tab', { name: 'Project questions' }).click()
      await main.getByRole('link', { name: /^Hardware and core/ }).click()
      const rows = page.getByRole('table').getByRole('row')
      await shows(rows.nth(1), 'What were the target numbers for this design')
      await lacks(page.getByRole('table'), first[0])
    })
    await check('Mental maths marks its three sums', async () => {
      await asha.go('/mock-interview?role=quant')
      await follow('Start Mental maths')
      for (const sum of ['2,961', '440', '53']) {
        await page.getByRole('textbox').fill(sum)
        await page.keyboard.press('Enter')
      }
      await shows(main, '2 of 3 right.')
      await shows(main, 'Wrong, it’s 441')
      await asha.go('/mock-interview')
    })
    await check('The advice says who it comes from, and links to them', async () => {
      const line = main.getByRole('listitem').filter({ hasText: 'off an IIT Madras resume' })
      const link = await line.getByRole('link').getAttribute('href')
      same(new URL(link!).hostname, 'internship.iitm.ac.in', 'a link to')
    })
    await check('On a phone Bala answers a project round, with the button above the keyboard and each question in sight', async () => {
      const { page: phone, go } = await open('bala', PHONE)
      await go('/mock-interview?round=projects&fixed=1')
      await fitsEverySize(phone, 'a question')
      await phone.getByRole('button', { name: 'Show what to cover' }).tap()
      const { bottom, height: screen } = await phone.locator('form > p').evaluate((el) => ({ bottom: el.getBoundingClientRect().bottom, height: window.innerHeight }))
      same(bottom <= screen, true, 'what to cover on the screen:')
      const next = phone.getByRole('button', { name: /^(Next question|Finish round)$/ })
      for (let n = 1; n <= 10; n++) {
        await shows(phone.getByRole('main'), `Question ${Math.ceil(n / 2)} of 5${n % 2 ? '' : ', follow-up'}`)
        const asked = (await phone.getByRole('main').getByRole('heading', { level: 2 }).first().boundingBox())!
        same(asked.y >= 56 && asked.y < 740, true, `question ${n} in sight:`)
        await phone.getByRole('textbox').tap()
        await phone.setViewportSize({ width: 360, height: 420 })
        await phone.getByRole('textbox').fill(`Answer ${n} from Bala`)
        const { y, height } = (await next.boundingBox())!
        same(y + height <= 420, true, `button above the keyboard at question ${n}:`)
        await next.tap()
        await phone.setViewportSize(PHONE)
      }
      await shows(phone.getByRole('main'), 'Compare your answers with the notes below them.')
      same(await phone.evaluate(() => window.scrollY), 0, 'the page is scrolled down by')
      await fitsEverySize(phone, 'the answers')
    })
  },
}
