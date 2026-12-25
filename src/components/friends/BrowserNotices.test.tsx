import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

vi.mock('@/context/AppContext', () => ({ useApp: () => ({ profile: { rollNo: 'ZZ24B101' } }) }))

class browser {
  static permission = 'default'
  static requestPermission = vi.fn()
}
let BrowserNotices: typeof import('./BrowserNotices').BrowserNotices
beforeEach(async () => {
  localStorage.clear()
  browser.permission = 'default'
  browser.requestPermission.mockReset()
  vi.stubGlobal('Notification', browser)
  // What the browser can do is found out once for each page load.
  vi.resetModules()
  BrowserNotices = (await import('./BrowserNotices')).BrowserNotices
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
const answers = (permission: string) =>
  browser.requestPermission.mockImplementation(async () => (browser.permission = permission))

test('the browser asks only after the button is pressed, and it can be turned off again', async () => {
  answers('granted')
  render(<BrowserNotices />)
  screen.getByText(/When it isn’t open, nothing arrives\.$/)
  expect(browser.requestPermission).not.toHaveBeenCalled()

  await userEvent.click(screen.getByRole('button', { name: 'Turn on browser notifications' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Turn off' }))
  screen.getByRole('button', { name: 'Turn on browser notifications' })
})

test('a browser that blocks them says how to allow them once beside the challenges, and always in the profile', async () => {
  answers('denied')
  const { container, unmount } = render(<BrowserNotices />)
  await userEvent.click(screen.getByRole('button', { name: 'Turn on browser notifications' }))
  await screen.findByText(/^Your browser blocks notifications/)
  expect(screen.queryByRole('button')).toBeNull()
  unmount()

  const later = render(<BrowserNotices />)
  expect(later.container.textContent).toBe('')
  expect(container.textContent).toBe('')
  render(<BrowserNotices inProfile />)
  screen.getByText(/^Your browser blocks notifications/)
})

test('a phone where a page can’t make a notification gets no switch', () => {
  // As in Chrome on Android, which has everything else.
  vi.stubGlobal('Notification', class {
    static permission = 'default'
    static requestPermission = vi.fn()
    constructor() {
      throw new TypeError('Illegal constructor. Use ServiceWorkerRegistration.showNotification() instead.')
    }
  })
  expect(render(<BrowserNotices />).container.textContent).toBe('')
  render(<BrowserNotices inProfile />)
  screen.getByText('This browser can’t show notifications. Challenges still appear on the site.')
  expect(screen.queryByRole('button')).toBeNull()
})
