import { act, cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeAll, expect, test, vi } from 'vitest'
import Shell from './Shell'

vi.mock('./Nav', () => ({ Sidebar: () => null, PhoneBar: () => null, titleFor: () => 'Page', usePlace: () => '/' }))
vi.mock('@/components/tour/TourOpener', () => ({ TourOpener: () => null }))
vi.mock('@/context/ChallengesContext', () => ({ useChallenges: () => ({}) }))

beforeAll(() => void (window.scrollTo = () => {}))
afterEach(cleanup)

function open(at: string) {
  const router = createMemoryRouter([{ element: <Shell />, children: [{ path: '*', element: <h1>Page</h1> }] }], {
    initialEntries: [at],
  })
  render(<RouterProvider router={router} useTransitions={false} />)
  return (to: string | number) => act(() => router.navigate(to as string))
}
const easesIn = () => screen.getByRole('heading').closest('.anim-page') !== null

test('a page they go to eases in, but not the first one, and not one they go back to', async () => {
  const go = open('/')
  expect(easesIn()).toBe(false)
  await go('/practice')
  expect(easesIn()).toBe(true)
  await go(-1)
  expect(easesIn()).toBe(false)
})

test('a filter doesn’t make the page ease in, even right after going back to it', async () => {
  const go = open('/practice')
  await go('/forum')
  await go(-1)
  await go('/practice?difficulty=hard')
  expect(easesIn()).toBe(false)
})

test('a paper opened from another page is still, because its clock is running', async () => {
  const go = open('/friends')
  await go('/mock-exam?challenge=c1')
  expect(easesIn()).toBe(false)
})
