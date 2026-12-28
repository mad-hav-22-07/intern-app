import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, expect, test } from 'vitest'
import { Row } from '@/components/friends/Row'

afterEach(cleanup)

function List() {
  const [names, setNames] = useState(['Asha', 'Bala', 'Chitra'])
  return (
    <main id="content" tabIndex={-1}>
      <ul>
        {names.map((name) => (
          <Row key={name} aria-label={name}>
            <button onClick={() => setNames(names.filter((n) => n !== name))}>Remove {name}</button>
          </Row>
        ))}
      </ul>
    </main>
  )
}

test('removing a row leaves the keyboard at the row beside it, and at the page after the last one', async () => {
  render(<List />)
  const remove = async (name: string) => {
    screen.getByRole('button', { name: `Remove ${name}` }).focus()
    await userEvent.keyboard('{Enter}')
  }
  await remove('Bala')
  expect(document.activeElement).toBe(screen.getByRole('listitem', { name: 'Chitra' }))
  await remove('Chitra')
  expect(document.activeElement).toBe(screen.getByRole('listitem', { name: 'Asha' }))
  await remove('Asha')
  expect(document.activeElement).toBe(screen.getByRole('main'))
})
