import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Challenge } from '@shared/contracts/friends'
import { startClock } from '@/lib/onClock'
import { ChallengesProvider, useChallenges } from './ChallengesContext'

vi.mock('./AppContext', () => ({ useApp: () => ({ profile: { id: 'u1', rollNo: 'ZZ24B101' } }) }))

const MINUTE = 60_000
/** This laptop is five minutes behind the server. */
const AHEAD = 5 * MINUTE
const at = (mins: number) => new Date(Date.now() + AHEAD + mins * MINUTE).toISOString()
const score = (n: number) => ({ score: n, total: 8, durationSecs: 600 })

const challenge = (id: string, name: string, part: Partial<Challenge> = {}): Challenge => ({
  id,
  opponent: { id, name, rollNo: 'ZZ24B102', branch: '', targetRoles: [] },
  sentByMe: false,
  examId: 'e4',
  startsInMins: 0,
  startsAt: null,
  closesAt: at(1440),
  status: 'pending',
  mine: null,
  theirs: null,
  ...part,
})

let challenges: Challenge[] = []
let posts: string[] = []
/** Flags raised by other tabs of the site. */
let elsewhere: string[] = []
const notified = vi.fn()

beforeEach(() => {
  localStorage.setItem('ipd.challenges.ZZ24B101', JSON.stringify({ shown: [], told: [] }))
  challenges = []
  posts = []
  elsewhere = []
  notified.mockClear()
  const raised: string[] = []
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: {
      async request(name: string, ...rest: unknown[]) {
        const job = rest.at(-1) as (lock: object) => unknown
        raised.push(name)
        try {
          return await job({ name })
        } finally {
          raised.splice(raised.indexOf(name), 1)
        }
      },
      query: async () => ({ held: [...raised, ...elsewhere].map((name) => ({ name })) }),
    },
  })
  vi.stubGlobal('BroadcastChannel', class { postMessage() {} close() {} })
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('Notification', Object.assign(notified, { permission: 'granted', requestPermission: vi.fn() }))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, { method }: RequestInit) => {
      if (method === 'POST') {
        posts.push(path)
        const [, id, verb] = /challenges\/(\w+)\/(\w+)/.exec(path)!
        challenges = challenges.map((c) =>
          c.id !== id ? c : { ...c, status: verb === 'accept' ? 'accepted' : 'declined', startsAt: verb === 'accept' ? at(c.startsInMins!) : null },
        )
        return new Response(JSON.stringify(challenges.find((c) => c.id === id)))
      }
      if (path === '/api/exams') {
        return new Response(JSON.stringify([{ id: 'e4', title: 'Guesstimates', role: 'consult', minutes: 20, questionCount: 8, difficulty: 'Medium' }]))
      }
      return new Response(JSON.stringify({ now: at(0), challenges }))
    }),
  )
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  hide(false)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function hide(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, value: hidden })
}

function Page() {
  const { waiting, refresh } = useChallenges()
  return (
    <>
      <p>{waiting} waiting</p>
      <textarea aria-label="Notes" />
      <button type="button" onClick={refresh}>Refresh</button>
    </>
  )
}

function open(path = '/') {
  const router = createMemoryRouter(
    [{ element: <ChallengesProvider><Outlet /></ChallengesProvider>, children: [{ path: '*', element: <Page /> }] }],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}
const fetchNow = () => act(async () => screen.getByRole('button', { name: 'Refresh' }).click())
const popup = () => screen.findByRole('region', { name: 'Challenges' })
const noPopup = async (waiting: number) => {
  await screen.findByText(`${waiting} waiting`)
  await act(() => new Promise((resolve) => setTimeout(resolve, 100)))
  expect(screen.queryByRole('region', { name: 'Challenges' })).toBeNull()
}

test('a friend’s challenge says who, which paper and when, without taking the focus, and only once', async () => {
  open()
  await screen.findByText('0 waiting')
  const notes = screen.getByRole('textbox')
  await userEvent.type(notes, 'half a')
  challenges = [challenge('c1', 'Bala Iyer', { startsInMins: 10 })]
  await fetchNow()
  const box = within(await popup())
  box.getByRole('heading', { name: 'Bala Iyer challenged you' })
  box.getByText('Guesstimates, 20 min. Starts 10 min after you accept.')
  expect(document.activeElement).toBe(notes)
  expect(screen.getByRole('status').textContent).toBe('Bala Iyer challenged you. Guesstimates, 20 min. Starts 10 min after you accept.')

  cleanup()
  open()
  await noPopup(1)
})

test('accepting one that starts now goes straight to its start page', async () => {
  challenges = [challenge('c1', 'Bala Iyer')]
  const router = open()
  await userEvent.click(within(await popup()).getByRole('button', { name: 'Accept' }))
  await waitFor(() => expect(router.state.location.pathname + router.state.location.search).toBe('/mock-exam?challenge=c1'))
  expect(posts).toEqual(['/api/friends/challenges/c1/accept'])
  await noPopup(1)
})

test('after accepting a later one the countdown is right on a laptop whose clock is five minutes behind', async () => {
  challenges = [challenge('c1', 'Bala Iyer', { startsInMins: 5 })]
  open()
  await userEvent.click(within(await popup()).getByRole('button', { name: 'Accept' }))
  await screen.findByRole('heading', { name: 'You accepted Bala Iyer’s challenge' })
  within(await popup()).getByText(/^Starts in (5:00|4:5\d)\.$/)
})

test('declining removes it', async () => {
  challenges = [challenge('c1', 'Bala Iyer')]
  open()
  await userEvent.click(within(await popup()).getByRole('button', { name: 'Decline' }))
  await noPopup(0)
  expect(posts).toEqual(['/api/friends/challenges/c1/decline'])
})

test('several at once are one popup that leads to the list', async () => {
  challenges = ['Bala', 'Chitra', 'Divya', 'Esha'].map((name, i) => challenge(`c${i}`, name))
  open()
  const box = within(await popup())
  box.getByRole('heading', { name: '4 updates on your challenges' })
  expect(box.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
    'Balachallenged you',
    'Chitrachallenged you',
    'Divyachallenged you',
    'and 1 more',
  ])
  await userEvent.click(box.getByRole('link', { name: 'See them all' }))
  await noPopup(4)
  cleanup()

  localStorage.removeItem('ipd.challenges.ZZ24B101')
  open('/friends?tab=challenges')
  await noPopup(4)
})

test('waits while a paper is on the clock, in this tab or another one, and comes after it', async () => {
  const stop = startClock()
  challenges = [challenge('c1', 'Bala Iyer')]
  open()
  await noPopup(1)
  elsewhere = ['ipd.clock']
  act(stop)
  await noPopup(1)
  elsewhere = []
  await fetchNow()
  await popup()
})

test('a finished challenge shows both scores', async () => {
  challenges = [challenge('c1', 'Bala Iyer', { status: 'finished', startsAt: at(-60), mine: score(6), theirs: score(4) })]
  open()
  const box = within(await popup())
  box.getByRole('heading', { name: 'You and Bala Iyer have both finished' })
  box.getByText('Guesstimates, 20 min. You won.')
  box.getByText('6/8 questions in 10m 0s')
  expect(box.getByRole('link').getAttribute('href')).toBe('/attempts/c1')
})

test('the browser’s notification comes once, only in the background, only if turned on, and never with a score', async () => {
  challenges = [challenge('c1', 'Bala Iyer', { status: 'finished', startsAt: at(-60), mine: score(6), theirs: score(4) })]
  hide(true)
  open()
  await noPopup(0)
  expect(notified).not.toHaveBeenCalled()

  localStorage.setItem('ipd.notify.ZZ24B101', 'on')
  elsewhere = ['ipd.screen']
  await fetchNow()
  await noPopup(0)
  expect(notified).not.toHaveBeenCalled()

  elsewhere = []
  await fetchNow()
  await waitFor(() => expect(notified).toHaveBeenCalledOnce())
  expect(notified.mock.calls[0]).toEqual([
    'You and Bala Iyer have both finished',
    { body: 'Guesstimates, 20 min.', tag: 'c1.result' },
  ])
  await fetchNow()
  await noPopup(0)
  expect(notified).toHaveBeenCalledOnce()

  // Back on the page, the popup has the result.
  hide(false)
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
  await popup()
})
