import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { runRemote } from '@/lib/judge'
import { useServiceDown } from './useServiceDown'

/** What the service answers to a program. It lists its languages all the same, as it really did for days. */
let answer: () => Response
const works = () => Response.json({ stdout: '1\n', status: { id: 3, description: 'Accepted' } })
const broken = () => new Response('', { status: 502 })
const fetch = vi.fn(async (url: string) => (url.endsWith('/languages') ? Response.json([{ id: 109 }]) : answer()))
const programs = () => fetch.mock.calls.filter(([url]) => url.includes('/submissions')).length

const MINUTE = 60_000
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const isDown = (needed = true) => renderHook(() => useServiceDown(needed)).result

beforeEach(async () => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', fetch)
  answer = works
  await runRemote([109], 'print(1)')
  await wait(60 * MINUTE)
  fetch.mockClear()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('a service that refuses every program is down, and is up again on its own once it works', async () => {
  answer = broken
  const down = isDown()
  await wait(0)
  expect(down.current).toBe(true)

  answer = works
  await wait(5 * MINUTE)
  expect(down.current).toBe(false)
})

test('a program that runs ends the notice at once', async () => {
  answer = broken
  const down = isDown()
  await wait(0)
  answer = works
  await act(() => runRemote([109], 'print(2)'))
  expect(down.current).toBe(false)
})

test('the service is left alone for JavaScript, and when it has just answered', async () => {
  isDown(false)
  await wait(10 * MINUTE)
  expect(programs()).toBe(0)

  isDown()
  await wait(0)
  cleanup()
  isDown()
  await wait(10 * MINUTE)
  expect(programs()).toBe(1)
})

test('a busy service and a student who is offline are not called down', async () => {
  answer = () => new Response('', { status: 429 })
  const down = isDown()
  await wait(0)
  expect(down.current).toBe(false)

  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  answer = () => { throw new TypeError('Failed to fetch') }
  let judgeDown: string | undefined
  await act(async () => void ({ judgeDown } = await runRemote([109], 'print(1)')))
  expect(judgeDown).toMatch(/^You are offline/)
  expect(down.current).toBe(false)
})

test('while it is down it is asked again, also after an answer that says nothing', async () => {
  answer = broken
  const down = isDown()
  await wait(0)
  answer = () => new Response('', { status: 429 })
  await wait(5 * MINUTE)
  expect(down.current).toBe(true)

  answer = works
  await wait(5 * MINUTE)
  expect(down.current).toBe(false)
})
