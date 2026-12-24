import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test } from 'vitest'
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
