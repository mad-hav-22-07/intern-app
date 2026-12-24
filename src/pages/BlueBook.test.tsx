import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import type { Company } from '@shared/contracts/bluebook'
import BlueBook from './BlueBook'

const company = (name: string): Company => ({
  id: name,
  name,
  profile: 'sde',
  role: 'Intern',
  edition: '2025-26',
  depts: [],
  rounds: [],
  jd: '',
  feedback: [],
})
const companies = [company('Goldman Sachs'), company('Optiver')]
vi.mock('@/data/bluebook', async (original) => ({
  ...(await original<typeof import('@/data/bluebook')>()),
  useCompanies: () => ({ companies, error: null, retry: () => {} }),
}))
vi.mock('@/context/AppContext', () => ({ useApp: () => ({ profile: { rollNo: 'ZZ24B101' } }) }))

afterEach(cleanup)

function Address() {
  return <output>{useLocation().search}</output>
}
const open = (search = '') => {
  render(
    <MemoryRouter initialEntries={[`/blue-book${search}`]}>
      <BlueBook />
      <Address />
    </MemoryRouter>,
  )
  return screen.queryByLabelText<HTMLInputElement>('Filter by company, role or topic')!
}

test('keeps every letter typed before the address has caught up', () => {
  const box = open()
  act(() => {
    for (const letter of 'goldman') fireEvent.change(box, { target: { value: box.value + letter } })
  })
  expect(box.value).toBe('goldman')
  expect(screen.getByRole('status').textContent).toBe('?q=goldman')
  expect(screen.queryByText('Optiver')).toBeNull()
})

test('clearing the filters keeps the view and the sort order', () => {
  const box = open('?q=nobody&season=2025-26&view=numbers&sort=-stipend')
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
  expect(box.value).toBe('')
  expect(screen.getByRole('status').textContent).toBe('?view=numbers&sort=-stipend')
})

test('the write-ups keep their filters in the address, and clearing them keeps the view', async () => {
  open('?view=links&profile=quant&kind=official&q=optiver')
  await screen.findByRole('link', { name: 'Trading internship and sample projects' })
  expect(screen.queryByRole('link', { name: 'Optiver trader, summer 2026' })).toBeNull()

  fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'experience' } })
  await screen.findByRole('link', { name: 'Optiver trader, summer 2026' })
  expect(screen.queryByRole('link', { name: 'Trading internship and sample projects' })).toBeNull()
  expect(screen.getByRole('status').textContent).toBe('?view=links&profile=quant&kind=experience&q=optiver')

  fireEvent.change(screen.getByLabelText('Search write-ups and guides'), { target: { value: 'nobody wrote this' } })
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
  expect(screen.getByRole('status').textContent).toBe('?view=links')
})
