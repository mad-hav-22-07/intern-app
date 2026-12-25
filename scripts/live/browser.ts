import { createHash } from 'node:crypto'
import type { Browser, BrowserContext, Page } from 'playwright-core'
import { Mismatch, PATIENCE_MS, shows } from '../testers/check'
import { TESTERS, tourSeen, type TesterName } from '../testers/people'
import { screenOf, waitWhenResized, type Person, type Size } from '../testers/visit'

/** Asleep, the database takes up to 35 seconds or longer, and the site asks again for 60. */
export const WAKING_MS = 65_000

const COGNITO = /^cognito-idp\.[\w-]+\.amazonaws\.com$/
const LOGIN_KEY = 'ipd.login.v1'

export type Site = {
  url: string
  /** Answers for other sites, when rehearsing. The live site's pages get the real ones. */
  outside?: (context: BrowserContext) => Promise<void>
}

/** A refusal is an answer that a check reads, and trouble at another site isn't ours. */
export function isOurError(site: string, text: string, from: string): boolean {
  if (/Content Security Policy/i.test(text)) return true
  const { origin, hostname, pathname } = new URL(from || site)
  if (origin !== site && !COGNITO.test(hostname)) return false
  if (/status of 4\d\d/.test(text)) return origin === site && !pathname.startsWith('/api/')
  // Chrome blames our page when another site doesn't let it read an answer.
  return !/^Access to fetch at '(?!https:\/\/cognito)/.test(text)
}

export function liveWindows(browser: Browser, { url: site, outside }: Site, passwords: Record<TesterName, string>) {
  const answers: { path: string; ms: number }[] = []
  /** What each browser keeps, and the login it sends with every request. */
  const saved: Partial<Record<TesterName, string>> = {}
  const logins: Partial<Record<TesterName, string>> = {}
  let errorsSeen = 0
  let pagesOpened = 0

  async function openPage(who: string, report: (error: string) => void, login?: string, on?: Size) {
    const localStorage = [...(login ? [{ name: LOGIN_KEY, value: login }] : []), ...(who in TESTERS ? [tourSeen(who as TesterName)] : [])]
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
    await outside?.(context)
    const page = await context.newPage()
    pagesOpened++
    waitWhenResized(page)
    page.on('pageerror', (error) => report(error.message))
    page.on('console', (line) => {
      const from = line.location().url
      if (line.type() === 'error' && isOurError(site, line.text(), from)) report(`${line.text()} ${from}`.trim())
    })
    page.on('request', (request) => {
      const login = request.headers()['x-login']
      if (login && who in TESTERS) logins[who as TesterName] = login.replace(/^Bearer /, '')
    })
    page.on('requestfinished', (request) => {
      const { origin, pathname } = new URL(request.url())
      const { requestStart, responseEnd } = request.timing()
      if (origin === site && pathname.startsWith('/api/') && !pathname.startsWith('/api/dev/')) {
        answers.push({ path: pathname, ms: Math.round(responseEnd - Math.max(requestStart, 0)) })
      }
    })
    return page
  }

  /** Types the roll number and password into the form that is open. */
  async function signIn(page: Page, who: TesterName) {
    await page.getByLabel('Roll number or institute email', { exact: true }).fill(TESTERS[who].roll)
    await page.getByLabel('Password', { exact: true }).fill(passwords[who])
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await page.getByRole('heading', { name: 'Sign in' }).waitFor({ state: 'detached' }).catch(async () => {
      const alert = await page.getByRole('alert').allInnerTexts()
      throw new Mismatch(`${TESTERS[who].name} to be signed in`, alert.join(' ') || 'the sign-in form is still there', page)
    })
    saved[who] = await page.evaluate((key) => localStorage.getItem(key) ?? undefined, LOGIN_KEY)
  }

  /** The windows of one group of checks, so an error is blamed on the group whose page it was in. */
  function group() {
    const pages: { who: string; page: Page }[] = []
    const errors: string[] = []
    const add = async (who: string, login?: string, on?: Size) => {
      const report = (error: string) => {
        errorsSeen++
        errors.push(error)
      }
      const page = await openPage(who, report, login, on)
      pages.push({ who, page })
      return page
    }
    return {
      pages,
      noCrash() {
        const [error] = errors.splice(0)
        if (error) throw new Mismatch('no error in the browser console', error)
      },
      openSignedOut: (on?: Size) => add('visitor', undefined, on),
      /** A new browser that signs in with the form. */
      async signInOn(who: TesterName, path = '/') {
        const page = await add(who)
        await page.goto(path)
        await shows(page.getByRole('heading'), 'Sign in')
        await signIn(page, who)
        return page
      },
      /** A new window of the browser this tester signed in on. */
      async open(who: TesterName, on?: Size): Promise<Person> {
        const page = await add(who, saved[who], on)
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
            const reply = await ask(site, loginOf(who), method, path, body)
            const text = await reply.text()
            return { status: reply.status, text, json: () => JSON.parse(text) }
          },
        }
      },
    }
  }

  const loginOf = (who: TesterName) => logins[who]!

  return {
    group,
    loginOf,
    answers,
    seen: () => ({ errors: errorsSeen, pages: pagesOpened }),
    /** Passwords and logins must never reach the terminal, not even inside an error. */
    hide(text: string) {
      const secrets = [passwords, saved, logins].flatMap((kept) => Object.values(kept))
      return secrets.reduce((line, secret) => line.replaceAll(secret, '(hidden)'), text)
    },
  }
}

export type Windows = ReturnType<typeof liveWindows>
export type Group = ReturnType<Windows['group']>

/** Asks the API without a browser. It sends what the site does, with the hash of a change. */
export function ask(site: string, login: string, method: string, path: string, body?: object) {
  const payload = body && JSON.stringify(body)
  return fetch(`${site}/api${path}`, {
    method,
    headers: {
      'x-login': `Bearer ${login}`,
      ...(payload && { 'content-type': 'application/json' }),
      ...(method !== 'GET' && { 'x-amz-content-sha256': createHash('sha256').update(payload ?? '').digest('hex') }),
    },
    body: payload,
    signal: AbortSignal.timeout(WAKING_MS),
  })
}

/** The same login with something changed: whose it is, until when, or who signed it. */
export function changedLogins(login: string, otherId: string): Record<string, string> {
  const [head, claims, signature] = login.split('.')
  const pack = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const change = (extra: object) => pack({ ...JSON.parse(Buffer.from(claims, 'base64url').toString()), ...extra })
  const flipped = (signature[0] === 'A' ? 'B' : 'A') + signature.slice(1)
  return {
    'another student’s id': [head, change({ sub: otherId }), signature].join('.'),
    'a later end': [head, change({ exp: 4102444800 }), signature].join('.'),
    'another signature': [head, claims, flipped].join('.'),
    'no signature': [pack({ alg: 'none' }), claims, ''].join('.'),
  }
}
