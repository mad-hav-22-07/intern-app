import { chromium, type Browser, type BrowserContextOptions, type Page } from 'playwright-core'
import type { Db } from '../../api/src/db/client'
import { DAY_MS } from '../../api/src/limits'
import { Mismatch, PATIENCE_MS } from './check'
import { TESTERS, tourSeen, type TesterName } from './people'
import type { Servers } from './servers'

const NO_CHROME = `Google Chrome isn’t on this computer, and the testers need it.
  Install it from https://www.google.com/chrome/ (on a Mac, drag it into Applications).
  Then run this again.`

export async function openChrome(): Promise<Browser> {
  try {
    // Ctrl+C is handled in run.ts, which also stops the servers.
    return await chromium.launch({ channel: 'chrome', handleSIGINT: false, handleSIGTERM: false })
  } catch (error) {
    if (/is not found at|not found/i.test((error as Error).message)) throw new Error(NO_CHROME)
    throw error
  }
}

/** The only contest the site hears of from outside. */
export const OUTSIDE_CONTEST = 'Codeforces Round 4242 (Div. 2)'

const codeforces = () => ({
  status: 'OK',
  result: [
    {
      id: 4242,
      name: OUTSIDE_CONTEST,
      phase: 'BEFORE',
      durationSeconds: 7200,
      startTimeSeconds: Math.floor((Date.now() + 3 * DAY_MS) / 1000),
    },
  ],
})

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
export type Reply = { status: number; text: string; json: <T>() => T }

export type Person = {
  page: Page
  go: (path: string) => Promise<void>
  /** Does something in the page and waits for the server to have saved it. */
  save: (path: string, action: () => Promise<void>) => Promise<void>
  /** Asks the API directly, the way someone with a script could. */
  api: (method: Method, path: string, body?: object) => Promise<Reply>
}

export type Size = { width: number; height: number }

/** The smallest phone we build for. */
export const PHONE: Size = { width: 360, height: 740 }

const LAPTOP: BrowserContextOptions = { viewport: { width: 1280, height: 800 } }

/** Fingers, no hovering, and the name an Android phone's browser gives itself. It is still Chrome, not an iPhone's Safari. */
const phone = (viewport: Size): BrowserContextOptions => ({
  viewport,
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 2,
  userAgent:
    'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
})

/** The size of the window, and what else makes it a phone. */
export const screenOf = (on?: Size) => (on ? phone(on) : LAPTOP)

/** The page hears of its new size in its next frame, and moves what depends on it in the one after. */
export function waitWhenResized(page: Page) {
  const resize = page.setViewportSize.bind(page)
  page.setViewportSize = async (size) => {
    await resize(size)
    await page.evaluate('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))')
  }
}

/** What a feature's checks get: its own site, and windows to open on it. */
export type Visit = {
  /** `logs` is what the API logs as an error in this one, where a failure is part of it. */
  check: (what: string, work: () => Promise<void>, logs?: string) => Promise<void>
  /** A new window with that tester signed in: on a laptop, or on a phone of the size given, such as `PHONE`. */
  open: (who: TesterName, on?: Size) => Promise<Person>
  /** A new window with nobody signed in. */
  openSignedOut: (on?: Size) => Promise<Page>
  db: Db
  /** The API's address, for asking without a login. */
  api: string
}

export type Feature = { name: string; run: (visit: Visit) => Promise<void> }

export function windows(browser: Browser, { site, api, apiErrors }: Servers) {
  const pages: { who: string; page: Page }[] = []
  const crashes: string[] = []

  async function openPage(who: string, on?: Size, localStorage: { name: string; value: string }[] = []) {
    const context = await browser.newContext({
      baseURL: site,
      ...screenOf(on),
      timezoneId: 'Asia/Kolkata',
      locale: 'en-IN',
      storageState: {
        cookies: [],
        origins: [{ origin: site, localStorage }],
      },
    })
    context.setDefaultTimeout(PATIENCE_MS)
    // Nothing leaves this computer, so another site being down can't fail a check.
    await context.route(
      (url) => url.origin !== site,
      (route) =>
        new URL(route.request().url()).hostname === 'codeforces.com'
          ? route.fulfill({ json: codeforces(), headers: { 'access-control-allow-origin': '*' } })
          : route.abort(),
    )
    const page = await context.newPage()
    waitWhenResized(page)
    page.on('pageerror', (error) => crashes.push(error.message))
    // The live site's list of what a page may load, in infra/content-security-policy.ts.
    page.on('console', (line) => {
      if (/Content Security Policy/i.test(line.text())) crashes.push(line.text())
    })
    pages.push({ who, page })
    return page
  }

  return {
    pages,
    /** Fails the check during which a page crashed or the API broke, even if nothing looked wrong. */
    noCrash(logs?: string) {
      const [crash] = crashes.splice(0)
      if (crash) throw new Mismatch('no crash in the page', crash)
      const [broken] = apiErrors.splice(0).filter((line) => !logs || !line.includes(logs))
      if (broken) throw new Mismatch('no error in the API', broken)
    },

    openSignedOut: (on?: Size) => openPage('visitor', on),

    async open(who: TesterName, on?: Size): Promise<Person> {
      const login = `dev.${TESTERS[who].roll}`
      const page = await openPage(who, on, [{ name: 'ipd.login.v1', value: login }, tourSeen(who)])
      return {
        page,
        go: async (path) => void (await page.goto(path)),
        async save(path, action) {
          const reply = page
            .waitForResponse((r) => r.request().method() !== 'GET' && new URL(r.url()).pathname.startsWith(`/api${path}`))
            .catch(() => null)
          await action()
          const status = (await reply)?.status()
          if (!status) throw new Mismatch('the page to send it to the server', 'nothing was sent', page)
          if (status >= 400) throw new Mismatch('the server to save it', `it answered ${status}`, page)
        },
        async api(method, path, body) {
          const reply = await fetch(`${api}/api${path}`, {
            method,
            headers: { authorization: `Bearer ${login}`, ...(body && { 'content-type': 'application/json' }) },
            body: body && JSON.stringify(body),
          })
          const text = await reply.text()
          return { status: reply.status, text, json: () => JSON.parse(text) }
        },
      }
    },
  }
}
