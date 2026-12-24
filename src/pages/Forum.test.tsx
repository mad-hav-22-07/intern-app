import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import Forum from './Forum'

const app = { profile: { name: 'Asha Rao', rollNo: 'CS23B001' }, logActivity: vi.fn() }
vi.mock('@/context/AppContext', () => ({ useApp: () => app }))

const send = vi.fn(async (url: string, init?: RequestInit) => {
  if (init?.method === 'POST') return new Response(JSON.stringify({ id: 'p1' }))
  return new Response(url.endsWith('/topics') ? '{}' : '[]')
})
beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('fetch', send)
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

async function post(anonymous: boolean) {
  render(<MemoryRouter><Forum /></MemoryRouter>)
  await userEvent.click(screen.getByRole('button', { name: 'New post' }))
  if (anonymous) await userEvent.click(screen.getByRole('button', { name: 'Posting as Asha Rao' }))
  await userEvent.type(screen.getByLabelText('Title'), 'Which rounds did they have?')
  await userEvent.type(screen.getByLabelText('Body'), 'Asking for next week.')
  await userEvent.click(screen.getByRole('button', { name: 'Post' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  const [, init] = send.mock.calls.find(([, init]) => init?.method === 'POST')!
  expect(JSON.parse(String(init!.body)).isAnonymous).toBe(anonymous)
}

test('a post with your name counts toward the day', async () => {
  await post(false)
  expect(app.logActivity).toHaveBeenCalledWith('forum')
})

// A friend watching the daily count go up as the post appears would know who wrote it.
test('an anonymous post does not', async () => {
  await post(true)
  expect(app.logActivity).not.toHaveBeenCalled()
})
