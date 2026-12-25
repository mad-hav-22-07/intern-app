import type { Company } from '@shared/contracts/bluebook'
import { gone, Mismatch, same, shows, textOf } from '../check'
import { misfits } from '../fits'
import { PHONE, type Feature } from '../visit'

export const assistant: Feature = {
  name: 'Assistant',
  async run({ check, open }) {
    const asha = await open('asha')
    const { page } = asha
    const main = page.getByRole('main')
    const chat = page.getByRole('log')
    const box = page.getByRole('textbox')
    const entries = (await asha.api('GET', '/bluebook/companies')).json<Company[]>()
    const optiver = entries.find((c) => c.name.startsWith('Optiver'))!
    const ask = async (question: string) => {
      await box.fill(question)
      await page.getByRole('button', { name: 'Send', exact: true }).click()
    }

    await check('"Ask about this company" opens the assistant with that company as the subject', async () => {
      await asha.go(`/blue-book/${optiver.id}`)
      await page.getByRole('link', { name: 'Ask about this company' }).click()
      await shows(main, `About ${optiver.name}`)
      await shows(main, 'questions left today')
    })
    await check('The reply appears as it is written, after saying what it is reading', async () => {
      await ask('What are the rounds at Optiver?')
      await shows(chat, 'Reading the Optiver entries')
      const early = await shows(chat, 'had these rounds')
      if (early.includes('against the clock')) throw new Error('The whole reply came at once')
      await shows(chat, 'Practise the first one against the clock.')
    })
    await check("What it says is in our data, as sentences and a list, with no links", async () => {
      const rounds = entries.filter((c) => c.name.startsWith('Optiver')).map((c) => c.rounds.join(' '))
      const said = await textOf(chat.getByRole('listitem').getByRole('listitem'))
      same(rounds.some((one) => one.replace(/\s+/g, ' ') === said), true, `an Optiver entry with the rounds "${said}":`)
      same(await chat.getByRole('link').count(), 0, 'links:')
      same(await main.getByText('**').count(), 0, 'stars left over from bold text:')
    })
    await check('A follow-up is answered from the whole book, and the count is right', async () => {
      const open = entries.filter((c) => c.profile === 'quant' && (c.allBranches || c.depts.includes('ME'))).length
      await ask('and which quant firms take mechanical?')
      await shows(chat, `There are ${open} quant entries open to ME`)
    })
    await check('Each question is counted', async () => {
      await shows(main, '10 questions left today')
    })
    await check('Visiting another page and coming back keeps the chat', async () => {
      await page.getByRole('link', { name: 'Competitions' }).click()
      await shows(page.getByRole('heading', { level: 1 }), 'Competitions')
      await page.getByRole('link', { name: 'Assistant' }).click()
      await shows(chat, 'quant entries open to ME')
    })
    await check('A reply cut off on the way says so, and Send again gets it whole', async () => {
      const half = '{"type":"text","text":"In 2025-26, Optiver"}\n'
      await page.route('**/api/assistant', (route) => route.fulfill({ body: half, contentType: 'application/x-ndjson' }))
      await ask('What are the rounds at Optiver?')
      await shows(chat, 'The connection dropped before the reply was finished. Send your question again.')
      await page.unroute('**/api/assistant')
      await chat.getByRole('button', { name: 'Send again' }).click()
      await shows(chat, 'against the clock')
    })
    await check('New chat starts over, and a reload keeps nothing', async () => {
      await page.getByRole('button', { name: 'New chat' }).click()
      await gone(chat.getByRole('listitem'), 'old messages')
      await ask('What are the rounds at Optiver?')
      await shows(chat, 'against the clock')
      await page.reload()
      await page.getByRole('list', { name: 'Questions to start with' }).waitFor()
      same(await chat.getByRole('listitem').count(), 0, 'messages after a reload:')
    })

    const { page: phone, go } = await open('bala', PHONE)
    const field = phone.getByRole('textbox')
    const send = phone.getByRole('button', { name: 'Send', exact: true })
    await check('On a phone the box and Send stay in sight with the keyboard open', async () => {
      await go(`/assistant?company=${optiver.id}`)
      await shows(phone.getByRole('main'), `About ${optiver.name}`)
      same(await misfits(phone), [], 'what is wrong before the first question:')
      await field.tap()
      // What an Android keyboard leaves of the window.
      const height = PHONE.height - 300
      await phone.setViewportSize({ ...PHONE, height })
      await field.fill('What are the rounds at Optiver? '.repeat(8))
      for (const part of [field, send]) {
        const { y, height: h } = (await part.boundingBox())!
        if (y < 56 || y + h > height) throw new Mismatch('the box and Send between the bar and the keyboard', `${y} to ${y + h} of ${height}`, phone)
      }
      await field.fill('What are the rounds at Optiver?')
      await send.tap()
      await phone.setViewportSize(PHONE)
      await shows(phone.getByRole('log'), 'against the clock')
      same(await field.evaluate((el) => el === document.activeElement), false, 'the keyboard still open:')
      same(await misfits(phone), [], 'what is wrong after a reply:')
    })
    await check('A reply longer than the phone stops with its question at the top, and New chat is below it', async () => {
      const lines = Array.from({ length: 40 }, (_, i) => `- Point ${i + 1} of a long reply\\n`)
      const body = [...lines.map((text) => `{"type":"text","text":"${text}"}`), '{"type":"done","questionsLeftToday":9}'].join('\n')
      await phone.route('**/api/assistant', (route) => route.fulfill({ body, contentType: 'application/x-ndjson' }))
      await field.fill('Tell me everything')
      await field.press('Enter')
      await shows(phone.getByRole('log'), 'Point 40')
      const { y } = (await phone.getByText('Tell me everything').boundingBox())!
      if (y < 56 || y > 120) throw new Mismatch('the question just under the bar', `it is at ${y}`, phone)
      await phone.unroute('**/api/assistant')
      await phone.getByRole('button', { name: 'New chat' }).tap()
      await phone.getByRole('list', { name: 'Questions to start with' }).waitFor()
    })
  },
}
