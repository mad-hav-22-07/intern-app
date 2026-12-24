import type { Company } from '@shared/contracts/bluebook'
import { gone, same, shows, textOf } from '../check'
import type { Feature } from '../visit'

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
  },
}
