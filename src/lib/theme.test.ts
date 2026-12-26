import { beforeEach, expect, test, vi } from 'vitest'

const KEY = 'ipd.theme'
const device = Object.assign(new EventTarget(), { matches: false })
const shown = () => document.documentElement.dataset.theme
const bar = () => document.querySelector<HTMLMetaElement>('[name="theme-color"]')!.content

function deviceTurns(dark: boolean) {
  device.matches = dark
  device.dispatchEvent(new Event('change'))
}

document.head.innerHTML = '<meta name="theme-color" content="" />'
vi.mocked(window.matchMedia).mockReturnValue(device as unknown as MediaQueryList)
const { chooseTheme, watchTheme } = await import('./theme')
watchTheme()

beforeEach(() => {
  chooseTheme('device')
  deviceTurns(false)
})

test('follows the device until the student chooses, and again after they choose Device', () => {
  deviceTurns(true)
  expect(shown()).toBe('dark')
  chooseTheme('light')
  expect(shown()).toBe('light')
  deviceTurns(false)
  deviceTurns(true)
  expect(shown()).toBe('light')
  chooseTheme('device')
  expect(shown()).toBe('dark')
  expect(localStorage.getItem(KEY)).toBeNull()
})

test('keeps the choice, and changes the bar a phone draws above the page', () => {
  const before = bar()
  chooseTheme('dark')
  expect(localStorage.getItem(KEY)).toBe('dark')
  expect(bar()).not.toBe(before)
  chooseTheme('light')
  expect(bar()).toBe(before)
})

test('follows a choice made in another tab', () => {
  localStorage.setItem(KEY, 'dark')
  window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: 'dark' }))
  expect(shown()).toBe('dark')
})

test('takes anything else that is saved there as Device', () => {
  localStorage.setItem(KEY, 'purple')
  deviceTurns(true)
  expect(shown()).toBe('dark')
})
