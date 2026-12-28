import { act, cleanup, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, MemoryRouter, Outlet, RouterProvider } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import type { Challenge } from '@shared/contracts/friends'
import { useChallengeList } from '@/components/friends/useChallenge'
import { startClock } from '@/lib/onClock'
import { useUnsaved } from '@/lib/unsaved'
import { ChallengesProvider, useChallenges } from './ChallengesContext'

const signOut = vi.hoisted(() => vi.fn())
vi.mock('./AppContext', () => ({ useApp: () => ({ profile: { id: 'u1', rollNo: 'ZZ24B101' }, signOut }) }))
// Every coding problem comes with it, which can take longer than a test waits.
beforeAll(() => import('@/components/friends/ChallengeNotices'), 60_000)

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
/** The full list, which the site asks for less often. */
let everything: Challenge[] = []
let posts: string[] = []
/** What the timer's question gets instead of an answer. */
let updates: (() => Promise<Response>) | null = null
let isUnsaved = false
/** Flags raised by other tabs of the site. */
let elsewhere: string[] = []
const notified = vi.fn()

beforeEach(() => {
  localStorage.setItem('ipd.challenges.ZZ24B101', JSON.stringify({ shown: [], told: [] }))
  challenges = []
  everything = []
  posts = []
  updates = null
  isUnsaved = false
  signOut.mockClear()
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
      if (path === '/api/friends/challenges') return new Response(JSON.stringify(everything))
      return updates ? updates() : new Response(JSON.stringify({ now: at(0), challenges }))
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
  const { waiting, refresh, error } = useChallenges()
  useUnsaved(isUnsaved)
  return (
    <>
      <p>{waiting} waiting</p>
      {error && <p role="alert">{error}</p>}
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
/** Without waiting for the reply. */
const fetchNowStuck = async () => act(() => screen.getByRole('button', { name: 'Refresh' }).click())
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

test('accepting never takes a student away from something they wrote and haven’t saved', async () => {
  isUnsaved = true
  challenges = [challenge('c1', 'Bala Iyer')]
  const router = open('/profile')
  await userEvent.click(within(await popup()).getByRole('button', { name: 'Accept' }))
  await screen.findByRole('heading', { name: 'You accepted Bala Iyer’s challenge. You can start' })
  const box = within(await popup())
  box.getByText('What you wrote on this page isn’t saved. Copy or save it before you leave.')
  expect(box.getByRole('link', { name: 'Take the paper' }).getAttribute('href')).toBe('/mock-exam?challenge=c1')
  expect(router.state.location.pathname).toBe('/profile')
})

test('accepting doesn’t wait for a question to the server that is stuck', async () => {
  challenges = [challenge('c1', 'Bala Iyer')]
  const router = open()
  const accept = within(await popup()).getByRole('button', { name: 'Accept' })
  updates = () => new Promise(() => {})
  await fetchNowStuck()
  await userEvent.click(accept)
  await waitFor(() => expect(router.state.location.search).toBe('?challenge=c1'))
})

test('after accepting a later one the countdown is right on a laptop whose clock is five minutes behind', async () => {
  challenges = [challenge('c1', 'Bala Iyer', { startsInMins: 5 })]
  open()
  await userEvent.click(within(await popup()).getByRole('button', { name: 'Accept' }))
  await screen.findByRole('heading', { name: 'You accepted Bala Iyer’s challenge' })
  within(await popup()).getByText(/ Starts in (5:00|4:5\d)\.$/)
})

test('declining removes it', async () => {
  challenges = [challenge('c1', 'Bala Iyer')]
  open()
  await userEvent.click(within(await popup()).getByRole('button', { name: 'Decline' }))
  await noPopup(0)
  expect(posts).toEqual(['/api/friends/challenges/c1/decline'])
})

test('of several at once, one can be answered on the spot, then the next, and the rest are a link to the list', async () => {
  challenges = ['Bala', 'Chitra', 'Divya', 'Esha', 'Farah'].map((name, i) => challenge(`c${i}`, name))
  open()
  const box = within(await popup())
  box.getByRole('heading', { name: 'Bala challenged you' })
  box.getByText('Guesstimates, 20 min. Starts when you accept.')
  // The second click of a double click must not answer Chitra too.
  await userEvent.dblClick(box.getByRole('button', { name: 'Decline' }))
  await screen.findByRole('heading', { name: 'Chitra challenged you' })
  expect(posts).toEqual(['/api/friends/challenges/c0/decline'])
  await userEvent.click(within(await popup()).getByRole('link', { name: '3 more updates on your challenges' }))
  await noPopup(4)
  cleanup()

  localStorage.removeItem('ipd.challenges.ZZ24B101')
  open('/friends?tab=challenges')
  await noPopup(4)
})

test('a new challenge goes before one the student accepted, and nobody is said to have accepted it but them', async () => {
  challenges = [challenge('c1', 'Asha Rao', { startsInMins: 5 })]
  open()
  await userEvent.click(within(await popup()).getByRole('button', { name: 'Accept' }))
  await screen.findByRole('heading', { name: 'You accepted Asha Rao’s challenge' })
  await userEvent.unhover(await popup())
  challenges = [...challenges, challenge('c2', 'Chitra Iyer', { startsInMins: 10 })]
  await fetchNow()
  await screen.findByRole('heading', { name: 'Chitra Iyer challenged you' })
  const box = within(await popup())
  box.getByText('Guesstimates, 20 min. Starts 10 min after you accept.')
  box.getByRole('button', { name: 'Accept' })
  box.getByRole('link', { name: 'You accepted Asha Rao’s challenge' })
})

test('an open box holds back the popup until it closes, but not the browser’s notification', async () => {
  const form = document.body.appendChild(document.createElement('div'))
  form.setAttribute('role', 'dialog')
  localStorage.setItem('ipd.notify.ZZ24B101', 'on')
  challenges = [challenge('c1', 'Bala Iyer')]
  hide(true)
  open()
  await waitFor(() => expect(notified).toHaveBeenCalledOnce())

  hide(false)
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
  await noPopup(1)
  await act(async () => form.remove())
  await popup()
})

test('the same challenge sent again after a decline is read out again', async () => {
  challenges = [challenge('c1', 'Bala Iyer')]
  open()
  await userEvent.click(within(await popup()).getByRole('button', { name: 'Decline' }))
  const said: string[] = []
  const status = screen.getByRole('status')
  new MutationObserver(() => said.push(status.textContent!)).observe(status, { childList: true, characterData: true, subtree: true })
  challenges = [challenge('c2', 'Bala Iyer')]
  await fetchNow()
  await popup()
  await waitFor(() => expect(said).toEqual(['', 'Bala Iyer challenged you. Guesstimates, 20 min. Starts when you accept.']))
})

test('Escape closes the popup, and it comes before the page for the keyboard', async () => {
  challenges = [challenge('c1', 'Bala Iyer')]
  open()
  await popup()
  await userEvent.tab()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }))
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('region', { name: 'Challenges' })).toBeNull()
})

test('if the server says the student isn’t signed in, they are signed out', async () => {
  updates = async () => new Response('{"error":{"code":"signed_out","message":"Sign in to continue."}}', { status: 401 })
  open()
  await waitFor(() => expect(signOut).toHaveBeenCalled())
})

test('a challenge withdrawn by unfriending leaves the list too, and older ones stay', async () => {
  challenges = [challenge('c1', 'Bala Iyer')]
  everything = [...challenges, challenge('c0', 'Chitra Iyer', { status: 'expired', closesAt: at(-2000) })]
  const { result } = renderHook(() => ({ list: useChallengeList(), refresh: useChallenges().refresh }), {
    wrapper: ({ children }) => <MemoryRouter><ChallengesProvider>{children}</ChallengesProvider></MemoryRouter>,
  })
  await waitFor(() => expect(result.current.list.data?.map((c) => c.id)).toEqual(['c1', 'c0']))
  challenges = []
  await act(() => result.current.refresh())
  expect(result.current.list.data?.map((c) => c.id)).toEqual(['c0'])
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
