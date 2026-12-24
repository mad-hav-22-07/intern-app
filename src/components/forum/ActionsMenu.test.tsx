import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { ActionsMenu } from './ActionsMenu'

afterEach(cleanup)

const open = async () => {
  const onDelete = vi.fn()
  render(<ActionsMenu subject="post" onDelete={onDelete} />)
  await userEvent.click(screen.getByRole('button', { name: 'Actions for this post' }))
  return onDelete
}

test('double-clicking Delete asks first and deletes nothing', async () => {
  const onDelete = await open()
  await userEvent.dblClick(screen.getByRole('button', { name: 'Delete' }))
  expect(onDelete).not.toHaveBeenCalled()

  await userEvent.click(screen.getByRole('button', { name: 'Delete post' }))
  expect(onDelete).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('keeping the post puts focus back on the menu button', async () => {
  const onDelete = await open()
  await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
  await userEvent.click(screen.getByRole('button', { name: 'Keep it' }))
  expect(onDelete).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Actions for this post' }))
})
