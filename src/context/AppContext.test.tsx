import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Me } from '@shared/contracts/me'
import { AppProvider, useApp } from './AppContext'

const TODAY = '2026-12-24'
const me = (changes: Partial<Me> = {}): Me => ({
  profile: {
    id: 'a3f0c9de-0000-4000-8000-000000000001',
    email: 'me23b000@smail.iitm.ac.in',
    rollNo: 'ME23B000',
    name: 'ME23B000',
    branch: '',
    year: '',
    cgpa: '',
    targetRoles: [],
    isAdmin: false,
  },
  items: { resource: [], competition: [], daily: [], problem: [] },
  activity: {},
  dailyGoal: 3,
  today: TODAY,
  ...changes,
})

type Call = { method: string; path: string; body: Record<string, unknown> | undefined }
let calls: Call[]
/** Answers one API call: a value for 200, an Error for a dropped connection, a Response for anything else. */
let answer: (call: Call) => unknown

beforeEach(() => {
  calls = []
  answer = () => me()
  localStorage.clear()
  localStorage.setItem('ipd.login.v1', 'dev.me23b000')
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const call = {
      method: init.method!,
      path: url.replace('/api', ''),
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    }
    calls.push(call)
    const reply = await answer(call)
    if (reply instanceof Error) throw reply
    return reply instanceof Response ? reply : new Response(JSON.stringify(reply))
  })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const failure = (status: number, message: string) =>
  new Response(JSON.stringify({ error: { code: 'x', message } }), { status })

let app: ReturnType<typeof useApp>
function Page() {
  app = useApp()
  return (
    <div>
      <p>{app.signedIn ? 'signed in' : 'login page'}</p>
      <p>done: {app.done.join(',') || 'nothing'}</p>
      <p>today: {app.streak.todayCount}</p>
      <button onClick={() => app.toggleDone('r-net')}>tick</button>
    </div>
  )
}
const open = () =>
  render(
    <AppProvider>
      <Page />
    </AppProvider>,
  )

/** The page starts listening just after it first shows, so let that finish first. */
async function comeBack() {
  await act(async () => {})
  act(() => void window.dispatchEvent(new Event('focus')))
}

const writes = () => calls.filter((c) => c.method !== 'GET')

test('shows neither zeros nor the login page while the account loads', async () => {
  let finish = (_: Me) => {}
  answer = () => new Promise<Me>((resolve) => (finish = resolve))
  open()
  await waitFor(() => expect(calls).toHaveLength(1))
  expect(screen.queryByText(/login page|today:/)).toBeNull()
  act(() => finish(me({ activity: { [TODAY]: 2 } })))
  await screen.findByText('today: 2')
})

test('offers a retry when the account does not load', async () => {
  answer = () => new Error('offline')
  open()
  await screen.findByText(/Can’t reach the server/)
  expect(screen.queryByText(/today:/)).toBeNull()

  answer = () => me()
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  await screen.findByText('signed in')
})

test('an expired login goes to the login page', async () => {
  answer = () => failure(401, 'Sign in to continue.')
  open()
  await screen.findByText('login page')
  expect(localStorage.getItem('ipd.login.v1')).toBeNull()
})

test('a tick shows at once, then takes the count the server gives', async () => {
  let finish = (_: unknown) => {}
  answer = (c) => (c.method === 'GET' ? me() : new Promise((resolve) => (finish = resolve)))
  open()
  await userEvent.click(await screen.findByText('tick'))
  screen.getByText('done: r-net')
  screen.getByText('today: 1')
  await act(async () => finish({ today: TODAY, count: 4 }))
  await screen.findByText('today: 4')
  expect(writes()).toEqual([
    { method: 'PUT', path: '/me/items', body: { kind: 'resource', ids: ['r-net'], done: true, log: true } },
  ])
})

test('a failed save is undone and the student is told', async () => {
  answer = (c) => (c.method === 'GET' ? me({ activity: { [TODAY]: 1 } }) : new Error('offline'))
  open()
  await userEvent.click(await screen.findByText('tick'))
  await screen.findByRole('alert')
  screen.getByText(/wasn’t saved/)
  screen.getByText('done: nothing')
  screen.getByText('today: 1')
})

test('three quick clicks are sent in order and end ticked', async () => {
  const server = new Set<string>()
  answer = async (c) => {
    if (c.method === 'GET') return me()
    // The first save is the slowest, so sending them together would end wrong.
    await new Promise((r) => setTimeout(r, 30 - 10 * writes().length))
    if (c.body!.done) server.add('r-net')
    else server.delete('r-net')
    return { today: TODAY, count: server.size }
  }
  open()
  await screen.findByText('tick')
  act(() => {
    app.toggleDone('r-net')
    app.toggleDone('r-net')
    app.toggleDone('r-net')
  })
  await waitFor(() => expect(writes()).toHaveLength(3))
  expect(writes().map((c) => c.body!.done)).toEqual([true, false, true])
  await waitFor(() => expect(server.has('r-net')).toBe(true))
  await screen.findByText('today: 1')
  screen.getByText('done: r-net')
})

test('one failed save does not undo the ones around it', async () => {
  answer = (c) => {
    if (c.method === 'GET') return me()
    return (c.body!.ids as string[])[0] === 'r-bad' ? failure(500, 'Broken.') : { today: TODAY, count: 1 }
  }
  open()
  await screen.findByText('tick')
  act(() => {
    app.toggleDone('r-one')
    app.toggleDone('r-bad')
    app.toggleDone('r-two')
  })
  await waitFor(() => expect(writes()).toHaveLength(3))
  await screen.findByText('done: r-one,r-two')
})

test('solved problems and study material are saved as different kinds', async () => {
  answer = (c) => (c.method === 'GET' ? me() : { today: TODAY, count: 1 })
  open()
  await screen.findByText('tick')
  act(() => {
    app.toggleDone('cp-pair-sum')
    app.toggleDone('sq-rank-by-package')
    app.setManyDone(['cp-pair-sum', 'nc-1', 'nc-2'], true)
  })
  await waitFor(() => expect(writes()).toHaveLength(3))
  expect(writes().map((c) => c.body)).toEqual([
    { kind: 'problem', ids: ['cp-pair-sum'], done: true, log: true },
    { kind: 'problem', ids: ['sq-rank-by-package'], done: true, log: true },
    { kind: 'resource', ids: ['nc-1', 'nc-2'], done: true, log: false },
  ])
})

test('a daily challenge that can’t be saved is tried once, not in a loop', async () => {
  // The Daily page saves a finished set from an effect like this one.
  function Daily() {
    const { solvedDaily, markDailySolved } = useApp()
    const solved = solvedDaily.includes('sde:1')
    useEffect(() => {
      if (!solved) markDailySolved('sde:1')
    }, [solved, markDailySolved])
    return <p>{solved ? 'solved' : 'unsolved'}</p>
  }
  answer = (c) => (c.method === 'GET' ? me() : new Error('offline'))
  render(
    <AppProvider>
      <Daily />
    </AppProvider>,
  )
  await screen.findByRole('alert')
  screen.getByText('unsolved')
  await new Promise((r) => setTimeout(r, 50))
  expect(writes()).toHaveLength(1)
})

test('nothing left in the queue is sent after signing out', async () => {
  let finish = (_: unknown) => {}
  answer = (c) => (c.method === 'GET' ? me() : new Promise((resolve) => (finish = resolve)))
  open()
  await screen.findByText('tick')
  act(() => {
    app.toggleDone('r-one')
    app.toggleDone('r-two')
  })
  await waitFor(() => expect(writes()).toHaveLength(1))
  act(() => app.signOut())
  await act(async () => finish({ today: TODAY, count: 1 }))
  screen.getByText('login page')
  screen.getByText('done: nothing')
  expect(writes()).toHaveLength(1)
})

test('offers old browser progress once, without the values every browser started with', async () => {
  localStorage.setItem('ipd.done.v1', JSON.stringify(['r-blind75', 'r-os', 'x-guide', 'r-net', 'cp-pair-sum']))
  localStorage.setItem('ipd.calendar.v1', JSON.stringify(['c2', 'c4', 'cf-2050']))
  localStorage.setItem('ipd.daily.v1', JSON.stringify(['sde:20445']))
  localStorage.setItem('ipd.activity.v1', JSON.stringify({ '2026-12-20': 3 }))
  answer = (c) =>
    c.method === 'GET' ? me() : me({ items: { ...me().items, resource: ['r-net'], problem: ['cp-pair-sum'] } })
  open()
  await screen.findByText(/4 finished items/)
  await userEvent.click(screen.getByRole('button', { name: 'Copy it' }))
  await screen.findByText('done: r-net,cp-pair-sum')
  expect(writes()).toEqual([
    {
      method: 'POST',
      path: '/me/import',
      body: {
        items: { resource: ['r-net'], problem: ['cp-pair-sum'], competition: ['cf-2050'], daily: ['sde:20445'] },
      },
    },
  ])
  expect(Object.keys(localStorage)).toEqual(['ipd.login.v1'])
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('old progress is kept if copying it fails', async () => {
  localStorage.setItem('ipd.done.v1', JSON.stringify(['r-net']))
  answer = (c) => (c.method === 'GET' ? me() : new Error('offline'))
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Copy it' }))
  await screen.findByText(/Nothing was copied/)
  expect(localStorage.getItem('ipd.done.v1')).not.toBeNull()
})

test('a browser holding only the starting values is cleaned up without asking', async () => {
  localStorage.setItem('ipd.done.v1', JSON.stringify(['r-blind75', 'r-os', 'x-guide']))
  localStorage.setItem('ipd.calendar.v1', JSON.stringify(['c2', 'c4']))
  open()
  await screen.findByText('signed in')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(Object.keys(localStorage)).toEqual(['ipd.login.v1'])
})

test('coming back to the tab shows what another tab saved', async () => {
  open()
  await screen.findByText('today: 0')
  answer = () => me({ activity: { [TODAY]: 2 }, items: { ...me().items, problem: ['cp-pair-sum'] } })
  await comeBack()
  await screen.findByText('today: 2')
  screen.getByText('done: cp-pair-sum')
})

test('closing the tab warns about an unsent save, not about a reload', async () => {
  answer = (c) => (calls.length > 1 ? new Promise(() => {}) : c.method === 'GET' && me())
  const closing = () => {
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    return event.defaultPrevented
  }
  open()
  await screen.findByText('tick')
  await comeBack()
  await waitFor(() => expect(calls).toHaveLength(2))
  expect(closing()).toBe(false)
  await userEvent.click(screen.getByText('tick'))
  expect(closing()).toBe(true)
})

/* A server that is full or whose database sleeps. Time is made up here. */

const full = () => new Response('{"message":"Rate Exceeded."}', { status: 429 })
const waking = () => new Response(JSON.stringify({ error: { code: 'database_waking', message: 'Still starting up.' } }), { status: 503 })

test('a student who arrives while the site is full or asleep sees why it takes long, and never an error', async () => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
  const replies = [full, full, waking, waking]
  answer = () => (replies.shift() ?? me)()
  open()
  await act(() => vi.advanceTimersByTimeAsync(3000))
  expect(screen.getByRole('status').textContent).toContain('Many students are here')
  await act(() => vi.advanceTimersByTimeAsync(4000))
  expect(screen.getByRole('status').textContent).toContain('the database has to start up first')
  expect(screen.queryByRole('alert')).toBeNull()
  await act(() => vi.advanceTimersByTimeAsync(10_000))
  expect(screen.getByText('signed in')).toBeTruthy()
  expect(calls).toHaveLength(5)
})

test('a tick made while the database sleeps stays ticked, says why it takes long, and is saved once', async () => {
  open()
  await screen.findByText('signed in')
  vi.useFakeTimers()
  // The real one takes real time, which this clock doesn't wait for.
  vi.spyOn(crypto.subtle, 'digest').mockResolvedValue(new ArrayBuffer(32))
  let isAsleep = true
  answer = ({ method }) => (isAsleep ? waking() : method === 'GET' ? me() : { today: TODAY, count: 1 })
  act(() => screen.getByText('tick').click())
  await act(() => vi.advanceTimersByTimeAsync(12_000))
  expect(screen.getByText('done: r-net')).toBeTruthy()
  expect(screen.getByText('The site is starting up')).toBeTruthy()
  isAsleep = false
  await act(() => vi.advanceTimersByTimeAsync(4000))
  expect(screen.queryByText('The site is starting up')).toBeNull()
  expect(screen.getByText('done: r-net')).toBeTruthy()
  expect(screen.getByText('today: 1')).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
  const tries = writes().length
  await act(() => vi.advanceTimersByTimeAsync(60_000))
  expect(writes()).toHaveLength(tries)
})

test('a tick that still waits when the student signs out leaves no message for the next one', async () => {
  open()
  await screen.findByText('signed in')
  answer = full
  await userEvent.click(screen.getByText('tick'))
  await waitFor(() => expect(writes()).toHaveLength(1))
  await act(async () => app.signOut())
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
  screen.getByText('login page')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(writes()).toHaveLength(1)
})

test('what is asked again because the student came back is not mentioned over their page', async () => {
  open()
  await screen.findByText('signed in')
  vi.useFakeTimers()
  answer = full
  await comeBack()
  await act(() => vi.advanceTimersByTimeAsync(5000))
  expect(calls.length).toBeGreaterThan(2)
  expect(screen.queryByText('The site is full right now')).toBeNull()
})
