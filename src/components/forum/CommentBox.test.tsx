import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { CommentBox } from './CommentTree'

const profile = { name: 'Asha', rollNo: 'ZZ24B101' }
vi.mock('@/context/AppContext', () => ({ useApp: () => ({ profile }) }))

const onSubmit = vi.fn(async () => {})
const open = () =>
  render(
    <CommentBox label="Write a comment" submitLabel="Comment" anonymity={{ start: false }} draftId="p1" onSubmit={onSubmit} />,
  )
const box = () => screen.getByLabelText<HTMLTextAreaElement>('Write a comment')

afterEach(() => {
  cleanup()
  localStorage.clear()
  profile.rollNo = 'ZZ24B101'
})

test('an unsent anonymous comment comes back after a reload, still anonymous', async () => {
  open()
  await userEvent.type(box(), 'Round two was hard')
  await userEvent.click(screen.getByLabelText('Post anonymously'))
  cleanup()
  open()
  expect(box().value).toBe('Round two was hard')
  expect(screen.getByLabelText<HTMLInputElement>('Post anonymously').checked).toBe(true)
})

test('another student on the same laptop does not see it', async () => {
  open()
  await userEvent.type(box(), 'Private thought')
  cleanup()
  profile.rollNo = 'ZZ24B102'
  open()
  expect(box().value).toBe('')
})

test('sending a comment clears the draft', async () => {
  open()
  await userEvent.type(box(), 'Thanks')
  await userEvent.click(screen.getByText('Comment'))
  cleanup()
  open()
  expect(box().value).toBe('')
})
