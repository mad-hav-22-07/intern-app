import { useState } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { SHOW_AFTER_MS, startWaiting } from '@/lib/waiting'
import { Modal } from './Modal'

afterEach(cleanup)

function Page({ field }: { field?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)}>Open</button>
      <button>Behind</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Edit post" footer={<button>Save</button>}>
        {field && <input aria-label="Title" autoFocus />}
      </Modal>
    </>
  )
}

test('Tab never reaches the page behind an open dialog', async () => {
  const user = userEvent.setup()
  render(<Page />)
  await user.click(screen.getByText('Open'))
  const dialog = screen.getByRole('dialog', { name: 'Edit post' })
  for (let i = 0; i < 5; i++) {
    await user.tab()
    expect(dialog.contains(document.activeElement)).toBe(true)
  }
  await user.tab({ shift: true })
  expect(dialog.contains(document.activeElement)).toBe(true)
})

test('Escape closes it and focus goes back to the button that opened it', async () => {
  const user = userEvent.setup()
  render(<Page field />)
  await user.click(screen.getByText('Open'))
  expect(document.activeElement).toBe(screen.getByLabelText('Title'))
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(screen.getByText('Open'))
})

test('typing in a dialog does not move focus when its parent re-renders', async () => {
  const user = userEvent.setup()
  render(<Page field />)
  await user.click(screen.getByText('Open'))
  await user.keyboard('Round one')
  expect(screen.getByLabelText<HTMLInputElement>('Title').value).toBe('Round one')
})

test('a click beside it closes it, but not the second click of the double click that opened it', () => {
  render(<Page />)
  fireEvent.click(screen.getByText('Open'))
  const backdrop = screen.getByRole('dialog').previousElementSibling!
  fireEvent.click(backdrop, { detail: 2 })
  screen.getByRole('dialog')
  fireEvent.click(backdrop, { detail: 1 })
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('says inside why a save takes long, because the note on the page is behind it', () => {
  vi.useFakeTimers()
  render(<Page />)
  fireEvent.click(screen.getByText('Open'))
  const waiting = startWaiting('waking')
  act(() => void vi.advanceTimersByTime(SHOW_AFTER_MS))
  expect(screen.getByRole('dialog').textContent).toContain('The site is starting up.')
  act(() => waiting.end())
  expect(screen.getByRole('dialog').textContent).not.toContain('starting up')
  vi.useRealTimers()
})

test('with two open, Escape closes only the one on top', async () => {
  const user = userEvent.setup()
  function Two() {
    const [open, setOpen] = useState(['End the round?', 'Leave this round?'])
    return open.map((title) => (
      <Modal key={title} open onClose={() => setOpen((all) => all.filter((t) => t !== title))} title={title}>
        <button>Stay</button>
      </Modal>
    ))
  }
  render(<Two />)
  await user.keyboard('{Escape}')
  expect(screen.getAllByRole('dialog')).toEqual([screen.getByRole('dialog', { name: 'End the round?' })])
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
})
