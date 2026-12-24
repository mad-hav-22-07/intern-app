import { isDeepStrictEqual, stripVTControlCharacters } from 'node:util'
import { setTimeout as wait } from 'node:timers/promises'
import type { Locator, Page } from 'playwright-core'

/** How long a page gets to show something. A slow laptop needs a few seconds. */
export const PATIENCE_MS = 10_000

/** A check that found something else. The person running it reads both texts. */
export class Mismatch extends Error {
  constructor(
    readonly expected: string,
    readonly saw: string,
    readonly page?: Page,
  ) {
    super(`expected ${expected}, saw ${saw}`)
  }
}

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()
const quoted = (what: string | RegExp) => (typeof what === 'string' ? `"${what}"` : `text like ${what}`)
const matches = (text: string, what: string | RegExp) =>
  typeof what === 'string' ? text.includes(what) : what.test(text)

export const textOf = async (where: Locator) => oneLine((await where.allInnerTexts()).join(' '))

/** Waits until that part of the page says it, and returns all it says. */
export async function shows(where: Locator, what: string | RegExp): Promise<string> {
  const giveUpAt = Date.now() + PATIENCE_MS
  let saw = ''
  do {
    saw = await textOf(where)
    if (matches(saw, what)) return saw
    await wait(50)
  } while (Date.now() < giveUpAt)
  throw new Mismatch(quoted(what), saw ? `"${saw}"` : `nothing at ${described(String(where))}`, where.page())
}

/** Looks once, so first wait for something that proves the page has loaded. */
export async function lacks(where: Locator, what: string | RegExp) {
  const saw = await textOf(where)
  if (matches(saw, what)) throw new Mismatch(`no ${quoted(what)}`, `"${saw}"`, where.page())
}

/** Waits until nothing on the page fits. */
export async function gone(where: Locator, what: string) {
  await where.first().waitFor({ state: 'detached' }).catch(async () => {
    throw new Mismatch(`no ${what}`, `"${await textOf(where)}"`, where.page())
  })
}

export function same(saw: unknown, expected: unknown, about = '') {
  if (isDeepStrictEqual(saw, expected)) return
  throw new Mismatch(`${about} ${JSON.stringify(expected)}`.trim(), JSON.stringify(saw) ?? 'nothing')
}

/** Turns Playwright's way of naming an element into words: `button "Send code"`. */
function described(locator: string): string {
  return locator
    .replace(/getByRole\('(\w+)', \{ name: (.+?)(?:, exact: true)? \}\)/g, '$1 $2')
    .replace(/getBy(?:Label|Text|Placeholder|Role)\((.+?)(?:, \{ exact: true \})?\)/g, '$1')
    .replaceAll(').', ') ')
    .replaceAll("'", '"')
}

/** What to tell the person about anything that went wrong in a check. */
export function explain(error: unknown): { expected?: string; saw: string; page?: Page } {
  if (error instanceof Mismatch) return error
  const message = stripVTControlCharacters(error instanceof Error ? error.message : String(error))
  const several = /strict mode violation: (.+) resolved to/.exec(message)?.[1]
  if (several) return { expected: `one ${described(several)}`, saw: 'more than one on the page' }
  const waitedFor = /waiting for (.+)/.exec(message)?.[1]
  if (!waitedFor) return { saw: oneLine(message).slice(0, 400) }
  const found = message.includes('locator resolved to')
  return {
    expected: `to use ${described(waitedFor)}`,
    saw: found ? 'it is on the page, but it is covered, disabled or moving' : 'it never appeared on the page',
  }
}
