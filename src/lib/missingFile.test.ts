import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { loadPart, reloadWhenReady } from './missingFile'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const refused = () => Promise.reject(new TypeError('Failed to fetch dynamically imported module'))

test('a refused part of a page is asked for again, at random moments', async () => {
  const load = vi.fn(refused).mockImplementationOnce(refused).mockImplementationOnce(refused)
  load.mockImplementation(() => Promise.resolve('trackers') as Promise<never>)
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const part = loadPart(load)
  await vi.advanceTimersByTimeAsync(499)
  expect(load).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(1001)
  expect(load).toHaveBeenCalledTimes(3)
  expect(await part).toBe('trackers')
})

test('after three more tries it fails, so the page can say so', async () => {
  const load = vi.fn(refused)
  const failed = vi.fn()
  void loadPart(load).catch(failed)
  await vi.advanceTimersByTimeAsync(60_000)
  expect(load).toHaveBeenCalledTimes(4)
  expect(failed).toHaveBeenCalledTimes(1)
})

test('offline, a page whose file is missing says so at once and asks for nothing', () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const gaveUp = vi.fn()
  reloadWhenReady(gaveUp)
  expect(gaveUp).toHaveBeenCalledTimes(1)
  expect(fetch).not.toHaveBeenCalled()
})
