import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import Forum from './Forum'
import ForumThread from './ForumThread'

const logActivity = vi.fn()
const app = { profile: { name: 'Asha Rao', rollNo: 'ZZ24B101' }, isAdmin: false, logActivity }
vi.mock('@/context/AppContext', () => ({ useApp: () => app }))

const written = {
  createdAt: '2026-12-24T06:00:00Z',
  editedAt: null,
  score: 1,
  myVote: 0,
  isMine: false,
  reportedByMe: false,
  author: null,
}
const post = {
  ...written,
  id: 'p1',
  title: 'Case rounds last week',
  body: 'What was asked?',
  topic: 'general',
  flair: 'Question',
  commentCount: 0,
  pinned: false,
  acceptedCommentId: null,
}
const comment = { ...written, id: 'c1', parentId: null, body: 'A market size.', deleted: false, isMine: true }

let sent: unknown[]
beforeEach(() => {
  sent = []
  vi.stubGlobal('fetch', async (url: string, { method, body }: RequestInit) => {
    const json = (value: unknown) => new Response(JSON.stringify(value))
    if (method === 'POST') {
      sent.push(JSON.parse(String(body)))
      return json(url.endsWith('/comments') ? comment : post)
    }
    if (url === '/api/forum/topics') return json({})
    return json(url === '/api/forum/posts/p1' ? { post, comments: [] } : [])
  })
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  logActivity.mockClear()
  vi.unstubAllGlobals()
})

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/forum" element={<Forum />} />
        <Route path="/forum/:postId" element={<ForumThread />} />
      </Routes>
    </MemoryRouter>,
  )

// Friends see each other's activity count, so it must not move when an anonymous post appears.
test.each([
  { anonymous: true, counted: 0 },
  { anonymous: false, counted: 1 },
])('a post with anonymous $anonymous adds $counted to today', async ({ anonymous, counted }) => {
  open('/forum')
  await userEvent.click(screen.getByRole('button', { name: 'New post' }))
  await userEvent.type(screen.getByLabelText('Title'), post.title)
  await userEvent.type(screen.getByLabelText('Body'), post.body)
  if (anonymous) await userEvent.click(screen.getByRole('button', { name: 'Posting as Asha Rao' }))
  await userEvent.click(screen.getByRole('button', { name: 'Post' }))
  await screen.findByRole('heading', { name: post.title })
  expect(sent).toMatchObject([{ isAnonymous: anonymous }])
  expect(logActivity).toHaveBeenCalledTimes(counted)
})

test.each([
  { anonymous: true, counted: 0 },
  { anonymous: false, counted: 1 },
])('a comment with anonymous $anonymous adds $counted to today', async ({ anonymous, counted }) => {
  open('/forum/p1')
  await userEvent.type(await screen.findByLabelText('Write an answer or a comment'), comment.body)
  if (anonymous) await userEvent.click(screen.getByRole('button', { name: 'Posting as Asha Rao' }))
  await userEvent.click(screen.getByRole('button', { name: 'Comment' }))
  await waitFor(() => expect(sent).toMatchObject([{ isAnonymous: anonymous }]))
  await screen.findByText(comment.body, { selector: ':not(textarea)' })
  expect(logActivity).toHaveBeenCalledTimes(counted)
})
