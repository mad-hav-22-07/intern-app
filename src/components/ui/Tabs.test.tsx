import { useState } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test } from 'vitest'
import { Tabs } from './Tabs'

afterEach(cleanup)

const items = ['a', 'b', 'c'].map((value) => ({ value, label: value.toUpperCase() }))

function Example({ start }: { start: string }) {
  const [value, setValue] = useState(start)
  return <Tabs value={value} onChange={setValue} items={items} />
}

test('arrow keys move between tabs and wrap round', async () => {
  const user = userEvent.setup()
  render(<Example start="a" />)
  await user.tab()
  await user.keyboard('{ArrowLeft}')
  expect(screen.getByRole('tab', { selected: true }).textContent).toBe('C')
  await user.keyboard('{ArrowRight}')
  expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'A', selected: true }))
})

test('can still be reached by keyboard when no tab is selected', async () => {
  const user = userEvent.setup()
  render(<Example start="gone" />)
  await user.tab()
  expect(document.activeElement?.textContent).toBe('A')
})
