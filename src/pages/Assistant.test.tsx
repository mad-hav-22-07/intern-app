import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { AssistantEvent, AssistantInput } from '@shared/contracts/assistant'
import type { Company } from '@shared/contracts/bluebook'
import Assistant from './Assistant'

const optiver = { id: 'bb-optiver', name: 'Optiver', role: 'Trading Intern', edition: '2025-26' } as Company
vi.mock('@/data/bluebook', () => ({ useCompanies: () => ({ companies: [optiver], error: null, retry: () => {} }) }))
/** The chat is kept by roll number, so a new one is a fresh start. */
let rollNo = 0
vi.mock('@/context/AppContext', () => ({ useApp: () => ({ profile: { id: 'u1', rollNo: `ZZ24B${rollNo}`, targetRoles: ['sde', 'quant'] } }) }))
vi.mock('@/lib/auth', () => ({ restore: async () => true }))

let status: () => Response
let sent: AssistantInput[]
let reply: ReadableStreamDefaultController<string>
let refusal: Response | null

beforeEach(() => {
  rollNo++
  sent = []
  refusal = null
  status = () => Response.json({ on: true, questionsLeftToday: 12 })
  window.scrollTo = () => {}
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    if (init.method === 'GET') return status()
    sent.push(JSON.parse(String(init.body)))
    if (refusal) return refusal
    const body = new ReadableStream<string>({
      start(controller) {
        reply = controller
        init.signal!.addEventListener('abort', () => controller.error(init.signal!.reason))
      },
    })
    return new Response(body.pipeThrough(new TextEncoderStream()))
  })
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllGlobals()
})

const open = (search = '') =>
  render(
    <MemoryRouter initialEntries={[`/assistant${search}`]}>
      <Assistant />
    </MemoryRouter>,
  )
const say = (...events: AssistantEvent[]) =>
  act(async () => {
    for (const event of events) reply.enqueue(`${JSON.stringify(event)}\n`)
  })
async function ask(text: string) {
  await userEvent.type(await screen.findByRole('textbox'), `${text}{Enter}`)
  await waitFor(() => expect(sent.at(-1)?.question).toBe(text))
}

test('shows what it is doing, then the reply as it is written, then what is left', async () => {
  open()
  await ask('What does Optiver ask?')
  await say({ type: 'doing', text: 'Reading the Optiver entries' })
  await screen.findByText('Reading the Optiver entries…')
  await say({ type: 'text', text: 'Mental ' })
  await screen.findByText('Mental')
  expect(screen.queryByText(/Reading the/)).toBeNull()
  // It can look something up again after it has begun to write.
  await say({ type: 'doing', text: 'Searching the Blue Book' })
  await screen.findByText('Searching the Blue Book…')
  await say({ type: 'text', text: 'maths.' }, { type: 'done', questionsLeftToday: 11 })
  await act(async () => reply.close())
  await screen.findByText('Mental maths.')
  await screen.findByText(/^11 questions left today/)
  expect(screen.queryAllByRole('link')).toEqual([])
})

test('a follow-up carries what was said and the current role, and a reply that failed is left out', async () => {
  localStorage.setItem('ipd.role.v1:u1', 'quant')
  open()
  await ask('one')
  await say({ type: 'text', text: 'First.' }, { type: 'done', questionsLeftToday: 11 })
  await act(async () => reply.close())
  await ask('two')
  await say({ type: 'text', text: 'Half' }, { type: 'failed', message: 'Claude is busy. Wait a minute.', canRetry: true, questionsLeftToday: 10 })
  await act(async () => reply.close())
  await screen.findByText('Claude is busy. Wait a minute.')
  await userEvent.click(screen.getByRole('button', { name: 'Send again' }))
  await waitFor(() => expect(sent).toHaveLength(3))
  expect(sent[2]).toEqual({
    question: 'two',
    history: [{ from: 'student', text: 'one' }, { from: 'assistant', text: 'First.' }],
    role: 'quant',
  })
})

test('a mistake on our side has no "Send again", because the same question would fail again', async () => {
  open()
  await ask('one')
  await say({ type: 'failed', message: 'Trying again won’t help.', canRetry: false, questionsLeftToday: 12 })
  await act(async () => reply.close())
  await screen.findByText('Trying again won’t help.')
  expect(screen.queryByRole('button', { name: 'Send again' })).toBeNull()
})

test('says where a question goes before the first one is asked', async () => {
  open()
  await screen.findByText(/^What you type is sent to Claude, an AI model made by Anthropic, without your name/)
})

test('a reply that ends without an ending says so', async () => {
  open()
  await ask('one')
  await say({ type: 'text', text: 'Half' })
  await act(async () => reply.close())
  await screen.findByText('The connection dropped before the reply was finished. Send your question again.')
  screen.getByText('Half')
})

test('Stop ends the reply and keeps what was written, and New chat empties the page', async () => {
  open()
  await ask('one')
  await say({ type: 'text', text: 'Half' })
  status = () => Response.json({ on: true, questionsLeftToday: 11 })
  await userEvent.click(await screen.findByRole('button', { name: 'Stop' }))
  await screen.findByText('You stopped this reply.')
  screen.getByText('Half')
  await screen.findByText(/^11 questions left today/)
  await userEvent.click(screen.getByRole('button', { name: 'New chat' }))
  expect(screen.queryByText('Half')).toBeNull()
  screen.getByRole('button', { name: 'What does Google ask in its interviews?' })
})

test('an empty chat has example questions for the current role, and one click asks one', async () => {
  localStorage.setItem('ipd.role.v1:u1', 'quant')
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'What are the rounds at Optiver?' }))
  await waitFor(() => expect(sent[0]).toEqual({ question: 'What are the rounds at Optiver?', history: [], role: 'quant' }))
  expect(screen.queryByRole('list', { name: 'Questions to start with' })).toBeNull()
})

test('a new chat during a reply does not get the rest of it', async () => {
  open()
  await ask('one')
  await say({ type: 'text', text: 'Half' })
  await userEvent.click(await screen.findByRole('button', { name: 'New chat' }))
  await waitFor(() => expect(screen.queryByText('You stopped this reply.')).toBeNull())
  expect(screen.queryByText('Half')).toBeNull()
})

test('opened from a company, that company is the subject until the student drops it', async () => {
  open('?company=bb-optiver')
  await screen.findByText('About Optiver, Trading Intern (2025-26)')
  await ask('cutoff?')
  expect(sent[0]).toMatchObject({ companyId: 'bb-optiver', role: 'sde' })
  await say({ type: 'done', questionsLeftToday: 11 })
  await act(async () => reply.close())
  await userEvent.click(screen.getByRole('button', { name: 'Ask about something else' }))
  await ask('and others?')
  expect(sent[1]).not.toHaveProperty('companyId')
})

test('without a key it says the assistant is not switched on, and shows no search', async () => {
  status = () => Response.json({ on: false, questionsLeftToday: 12 })
  open()
  await screen.findByText('The assistant isn’t switched on yet')
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(screen.getByRole('link', { name: 'Open the Blue Book' }).getAttribute('href')).toBe('/blue-book')
})

test('when nothing loads it says why, and Try again loads it', async () => {
  status = () => Response.json({ error: { code: 'server_error', message: 'Something broke on our side. Try again.' } }, { status: 500 })
  open()
  await screen.findByText('Something broke on our side. Try again.')
  status = () => Response.json({ on: true, questionsLeftToday: 12 })
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  await screen.findByRole('textbox')
})

test('with no questions left a notice takes the place of the box, and a refusal is shown in its own words', async () => {
  refusal = Response.json({ error: { code: 'daily_limit', message: 'You’ve asked all 12 questions for today.' } }, { status: 429 })
  open()
  await ask('one')
  await screen.findByText('You’ve asked all 12 questions for today.')
  cleanup()
  rollNo++
  status = () => Response.json({ on: true, questionsLeftToday: 0 })
  open()
  await screen.findByText('You’ve asked all of today’s questions')
  expect(screen.queryByRole('textbox')).toBeNull()
})
