import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { FINDINGS, WRITE_UPS } from '@/data/writeUps'
import { OutsideLinks } from './OutsideLinks'
import { PageDate } from './PageDate'

afterEach(cleanup)

const section = (name: string) => within(screen.getByRole('heading', { name }).closest('section')!)
const addresses = (name: string) => section(name).getAllByRole<HTMLAnchorElement>('link').map((a) => a.getAttribute('href'))

test('a company page shows all of its own links and nobody else’s, split by who wrote them', async () => {
  render(<OutsideLinks company="Amazon" />)
  await screen.findByRole('heading', { name: 'From outside the Blue Book' })
  fireEvent.click(screen.getByRole('button', { name: /^Show \d+ more$/ }))

  const own = WRITE_UPS.filter((w) => w.companies.includes('Amazon'))
  expect(own).toHaveLength(13)
  expect(addresses('What the company says')).toEqual(own.filter((w) => w.official).map((w) => w.url))
  expect(addresses('Write-ups and forum posts by others')).toEqual(own.filter((w) => !w.official).map((w) => w.url))
})

test('a finding says who it comes from and links to its sources', async () => {
  render(<OutsideLinks company="Quadeye" />)
  await screen.findByRole('heading', { name: 'Main points from these pages' })
  const own = FINDINGS.filter((f) => f.companies.includes('Quadeye'))
  for (const f of own) {
    const row = within(screen.getByText(f.text).closest('li')!)
    row.getByText('Several students say')
    const links = row.getAllByRole('link', { hidden: true }).map((a) => a.getAttribute('href'))
    expect(links.sort()).toEqual([...f.sources].sort())
  }
})

test('a page from 2023 is marked old, and one from 2024 is not', () => {
  const [page] = WRITE_UPS
  render(<PageDate writeUp={{ ...page, date: '2023-12' }} />)
  screen.getByText('Old')
  cleanup()
  render(<PageDate writeUp={{ ...page, date: '2024-01' }} />)
  expect(screen.queryByText('Old')).toBeNull()
})

test('a company nobody has written about shows nothing', async () => {
  const { container } = render(<OutsideLinks company="Tech Mahindra" />)
  await import('@/data/writeUps')
  await new Promise((done) => setTimeout(done))
  expect(container.innerHTML).toBe('')
})
