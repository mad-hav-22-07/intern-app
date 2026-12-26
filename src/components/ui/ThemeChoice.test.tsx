import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test } from 'vitest'
import { chooseTheme } from '@/lib/theme'
import { ThemeChoice } from './ThemeChoice'

afterEach(() => {
  cleanup()
  chooseTheme('device')
})

const chosen = () => screen.getAllByRole<HTMLInputElement>('radio').filter((radio) => radio.checked)

test('is one group of three, starts at Device, and a press changes the site', async () => {
  render(<ThemeChoice />)
  expect(screen.getByRole('radiogroup', { name: 'Light or dark' })).toBeTruthy()
  expect(chosen()).toEqual([screen.getByRole('radio', { name: 'Device' })])
  await userEvent.click(screen.getByText('Dark'))
  expect(chosen()).toEqual([screen.getByRole('radio', { name: 'Dark' })])
  expect(document.documentElement.dataset.theme).toBe('dark')
})

test('works with the keyboard: Tab goes to the chosen one, and arrows choose', async () => {
  render(<ThemeChoice />)
  await userEvent.tab()
  expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Device' }))
  await userEvent.keyboard('{ArrowLeft}')
  expect(document.documentElement.dataset.theme).toBe('dark')
})

test('two on one page, in the menu and the profile, agree', async () => {
  render(<><ThemeChoice /><ThemeChoice /></>)
  await userEvent.click(screen.getAllByText('Light')[0])
  expect(chosen()).toEqual(screen.getAllByRole('radio', { name: 'Light' }))
})
