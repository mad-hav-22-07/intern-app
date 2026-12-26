import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

/* The real page and client in `auth.ts`. Only Cognito's answers are made up. */

let calls: { action: string; body: Record<string, unknown> }[]
let refuse: Record<string, string>
let woken: number
let reopen: () => void

const field = (name: string) => screen.queryByLabelText<HTMLInputElement>(name)
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))
const ADDRESS = 'Roll number or institute email'
const CODE = 'Code from the email'

beforeEach(async () => {
  calls = []
  refuse = {}
  woken = 0
  vi.resetModules()
  vi.stubEnv('VITE_COGNITO_REGION', 'ap-south-1')
  vi.stubEnv('VITE_COGNITO_CLIENT_ID', 'client1')
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url === '/api/wake') {
      woken++
      throw new TypeError('network')
    }
    const action = (init.headers as Record<string, string>)['x-amz-target'].split('.')[1]
    calls.push({ action, body: JSON.parse(String(init.body)) })
    if (refuse[action] === 'Offline') throw new TypeError('network')
    if (refuse[action]) return new Response(JSON.stringify({ __type: refuse[action] }), { status: 400 })
    const tokens = { IdToken: `h.${btoa('{"iat":0,"exp":3600}')}.s`, AccessToken: 'access1' }
    return new Response(JSON.stringify({ AuthenticationResult: tokens }))
  })
  const { signIn } = await import('@/lib/auth')
  vi.doMock('@/context/AppContext', () => ({ useApp: () => ({ signIn }) }))
  const { default: Login } = await import('./Login')
  const open = () =>
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Login />
      </MemoryRouter>,
    )
  open()
  reopen = () => {
    cleanup()
    open()
  }
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  sessionStorage.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

async function askForCode() {
  await press('Create an account')
  await userEvent.type(field(ADDRESS)!, 'zz24b201')
  await press('Send code')
}

test('opening the page wakes the database once, and nobody notices when that fails', async () => {
  await vi.waitFor(() => expect(woken).toBe(1))
  await press('Create an account')
  reopen()
  await screen.findByRole('heading', { name: 'Sign in' })
  expect(woken).toBe(1)
  expect(screen.queryByRole('alert')).toBeNull()
})

test('asks for the code first, and for a name and password only once it is right', async () => {
  await askForCode()
  expect(screen.getByText('zz24b201@smail.iitm.ac.in')).toBeTruthy()
  expect(field('Password')).toBeNull()

  refuse.ConfirmSignUp = 'CodeMismatchException'
  await userEvent.type(field(CODE)!, '111111')
  await press('Continue')
  expect(screen.getByRole('alert').textContent).toContain('isn’t right')
  expect(field(CODE)!.value).toBe('111111')
  expect(field('Password')).toBeNull()

  refuse = {}
  await press('Continue')
  expect(field('Password')).toBeTruthy()
  expect(field('Full name')).toBeTruthy()
})

test('a page that reloads while the code is read opens at the code again, for the same sign-up', async () => {
  await askForCode()
  reopen()
  screen.getByRole('heading', { name: 'Check your email' })
  screen.getByText('zz24b201@smail.iitm.ac.in')
  await userEvent.type(field(CODE)!, '123456')
  await press('Continue')
  reopen()
  await userEvent.type(field('Full name')!, 'Asha Rao')
  await userEvent.type(field('Password')!, 'monsoon2026')
  expect(JSON.stringify(sessionStorage)).not.toMatch(/123456|monsoon2026/)
  await press('Create account')
  expect(calls.map((c) => c.action)).toEqual([
    'SignUp', 'ConfirmSignUp', 'InitiateAuth', 'UpdateUserAttributes', 'ChangePassword', 'InitiateAuth',
  ])
  expect(calls[1].body.Username).toBe(calls[0].body.Username)
  expect(sessionStorage).toHaveLength(0)
})

test('losing the connection on the last step keeps what was typed, and trying again finishes', async () => {
  await askForCode()
  await userEvent.type(field(CODE)!, '123456')
  await press('Continue')
  await userEvent.type(field('Full name')!, 'Asha Rao')
  await userEvent.type(field('Password')!, 'monsoon2026')
  refuse.ChangePassword = 'Offline'
  await press('Create account')
  expect(screen.getByRole('alert').textContent).toContain('connection')
  expect(field('Full name')!.value).toBe('Asha Rao')
  expect(field('Password')!.value).toBe('monsoon2026')

  refuse = {}
  await press('Create account')
  expect(calls.at(-1)).toMatchObject({
    action: 'InitiateAuth',
    body: { AuthParameters: { USERNAME: 'zz24b201@smail.iitm.ac.in', PASSWORD: 'monsoon2026' } },
  })
})

test('someone with an account is told so after the code, with the address filled in', async () => {
  await askForCode()
  refuse.ConfirmSignUp = 'AliasExistsException'
  await userEvent.type(field(CODE)!, '123456')
  await press('Continue')
  expect(screen.getByRole('status').textContent).toContain('You already have an account')
  expect(field(ADDRESS)!.value).toBe('zz24b201')
  expect(screen.getByRole('button', { name: 'Forgot password?' })).toBeTruthy()
})

test('a new code can be asked for after 30 seconds, and it belongs to the same sign-up', async () => {
  await press('Create an account')
  await userEvent.type(field(ADDRESS)!, 'zz24b201')
  vi.useFakeTimers()
  fireEvent.click(screen.getByRole('button', { name: 'Send code' }))
  await act(() => vi.advanceTimersByTimeAsync(0))
  const waiting = screen.getByRole<HTMLButtonElement>('button', { name: /^Send a new code in \d+ s$/ })
  expect(waiting.disabled).toBe(true)

  await act(() => vi.advanceTimersByTimeAsync(31_000))
  fireEvent.click(screen.getByRole('button', { name: 'Send a new code' }))
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(calls.map((c) => c.action)).toEqual(['SignUp', 'ResendConfirmationCode'])
  expect(calls[1].body.Username).toBe(calls[0].body.Username)
  expect(screen.getByRole<HTMLButtonElement>('button', { name: /Send a new code in/ }).disabled).toBe(true)
})

test('the last step can be left for another account, and doesn’t come back', async () => {
  await askForCode()
  await userEvent.type(field(CODE)!, '123456')
  await press('Continue')
  reopen()
  await userEvent.type(field('Password')!, 'monsoon2026')
  await press('Sign in to another account')
  screen.getByRole('heading', { name: 'Sign in' })
  expect([field(ADDRESS)!.value, field('Password')!.value]).toEqual(['', ''])
  reopen()
  screen.getByRole('heading', { name: 'Sign in' })
})

test('a sign-up under way is forgotten once someone logs out', async () => {
  await askForCode()
  const { signOut } = await import('@/lib/auth')
  signOut()
  reopen()
  screen.getByRole('heading', { name: 'Sign in' })
})

test('a second tap on Send code can’t press the link that moves under it', async () => {
  await press('Create an account')
  await userEvent.type(field(ADDRESS)!, 'zz24b201')
  const answered = fetch
  let reply = () => {}
  vi.stubGlobal('fetch', (...call: Parameters<typeof fetch>) => new Promise<void>((r) => (reply = r)).then(() => answered(...call)))
  await press('Send code')
  await press('Sign in')
  screen.getByRole('heading', { name: 'Create your account' })
  reply()
  await screen.findByRole('heading', { name: 'Check your email' })
})
