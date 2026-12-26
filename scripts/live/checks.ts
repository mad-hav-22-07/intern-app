import { randomUUID } from 'node:crypto'
import type { Page } from 'playwright-core'
import { MAX_CODE, type Attempt } from '@shared/contracts/attempts'
import type { AssistantStatus } from '@shared/contracts/assistant'
import type { Company } from '@shared/contracts/bluebook'
import type { FriendsOverview } from '@shared/contracts/friends'
import type { Me } from '@shared/contracts/me'
import { users } from '../../api/src/db/schema'
import { CONTENT_SECURITY_POLICY } from '../../infra/content-security-policy'
import { SOLUTIONS } from '../solutions'
import { SQL_SOLUTIONS } from '../solutions/sql'
import { Mismatch, same, shows, textOf } from '../testers/check'
import { TESTERS, type TesterName } from '../testers/people'
import type { Person, Visit } from '../testers/visit'
import { ask, changedLogins, WAKING_MS, type Group } from './browser'
import { addPast, countRows } from './rows'

export type LiveVisit = Omit<Visit, 'check'> & {
  /** What the work returns is printed after "works". */
  check: (what: string, work: () => Promise<string | void>) => Promise<void>
  /** Signs in with the form, on a new browser. */
  signInOn: Group['signInOn']
  /** The login a tester's browser sends. */
  loginOf: (who: TesterName) => string
  site: string
  ids: Record<TesterName, string>
  /** False when rehearsing on this laptop, where some answers come from stand-ins. */
  isLive: boolean
  /** Remembers an account to remove at the end. */
  remember: (username: string) => void
  /** Milliseconds. */
  first: { answer?: number; data?: number }
}

const JUDGE_MS = 40_000
const SIGN_UP_ROLL = 'zz24b105'

const main = (page: Page) => page.getByRole('main')
const inSeconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`
const streakOf = async (page: Page) => /^(\d+)-day streak/.exec(await shows(page.getByLabel('Streak'), /\d+-day streak/))![1]

export async function reaching({ check, openSignedOut, site, first }: LiveVisit) {
  await check('The API answers', async () => {
    const from = Date.now()
    const reply = await fetch(`${site}/api/health`, { signal: AbortSignal.timeout(WAKING_MS) })
    same(await reply.text(), '{"ok":true}', 'answer')
    first.answer = Date.now() - from
    return `first answer after ${inSeconds(first.answer)}`
  })
  await check('Typing the address of the forum opens the site, with its security rules, and asks for a login', async () => {
    const page = await openSignedOut()
    const reply = await page.goto('/forum')
    same(reply!.status(), 200, 'answer')
    same(reply!.headers()['content-security-policy'], CONTENT_SECURITY_POLICY, 'rules')
    await shows(page.getByRole('heading'), 'Sign in')
  })
}

export async function signingIn({ check, openSignedOut, signInOn, loginOf, site, ids, db, isLive, first }: LiveVisit) {
  let asha: Page
  const signedIn = (page: Page) => page.getByRole('heading', { name: 'Forum', exact: true }).waitFor({ timeout: WAKING_MS })

  await check('Asha signs in with her roll number and password, and lands on the forum she asked for', async () => {
    asha = await signInOn('asha', '/forum')
    const from = Date.now()
    let tries = 1
    // After a long sleep the database can need more than one try.
    await signedIn(asha).catch(async () => {
      tries++
      await asha.reload()
      await signedIn(asha)
    })
    first.data = Date.now() - from
    return `her page took ${inSeconds(first.data)}${tries > 1 ? ', and only the second try worked' : ''}`
  })
  await check('Bala, Chitra and Divya sign in too, and each gets their own account', async () => {
    const others = ['bala', 'chitra', 'divya'] as const
    await Promise.all(others.map(async (who) => signedIn(await signInOn(who, '/forum'))))
    for (const who of Object.keys(TESTERS) as TesterName[]) {
      const { name, branch, cgpa, targetRoles, roll } = TESTERS[who]
      const login = loginOf(who)
      const { profile } = (await (await ask(site, login, 'GET', '/me')).json()) as Me
      same([profile.id, profile.rollNo, profile.name], [ids[who], roll.toUpperCase(), name], 'account')
      // A year no real post is likely to mention, because a later check looks for it on the forum.
      const saved = await ask(site, login, 'PATCH', '/me/profile', { branch, year: '3rd year (test)', cgpa, targetRoles })
      same(saved.status, 200, 'answer to saving a profile')
    }
    await addPast(db, ids)
  })
  await check('After a refresh Asha is still signed in, with her streak', async () => {
    await asha.reload()
    await shows(asha.getByRole('heading'), 'Forum')
    same(await streakOf(asha), '4', 'streak')
  })
  await check('On a second browser she sees the same streak', async () => {
    const second = await signInOn('asha')
    same(await streakOf(second), await streakOf(asha), 'streak')
  })
  await check('A wrong password is refused', async () => {
    const page = await openSignedOut()
    await page.goto('/')
    await page.getByLabel('Roll number or institute email', { exact: true }).fill(TESTERS.chitra.roll)
    await page.getByLabel('Password', { exact: true }).fill('not-her-password-1')
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await shows(page.getByRole('alert'), 'email and password don’t match')
  })
  if (isLive) {
    await check("A login that someone has changed is refused", async () => {
      for (const [what, login] of Object.entries(changedLogins(loginOf('bala'), ids.asha))) {
        same((await ask(site, login, 'GET', '/me')).status, 401, `answer to a login with ${what}`)
      }
    })
  }
}

export async function signUpForm({ check, openSignedOut, remember, isLive }: LiveVisit) {
  await check('The sign-up form accepts a new roll number and goes on to "enter the code"', async () => {
    const page = await openSignedOut()
    page.on('request', (request) => {
      if (request.headers()['x-amz-target']?.endsWith('.SignUp')) remember(request.postDataJSON().Username)
    })
    await page.goto('/')
    await page.getByRole('button', { name: 'Create an account' }).click()
    await page.getByLabel('Roll number or institute email', { exact: true }).fill(SIGN_UP_ROLL)
    await page.getByRole('button', { name: 'Send code' }).click()
    await shows(page.getByRole('heading'), 'Check your email')
    await page.getByLabel('Code from the email', { exact: true }).waitFor()
    return isLive ? `the code went to ${SIGN_UP_ROLL}, which nobody has` : undefined
  })
}

export async function blueBook({ check, open }: LiveVisit) {
  const divya = await open('divya')
  const { page } = divya
  await check('The Blue Book shows every entry', async () => {
    const entries = (await divya.api('GET', '/bluebook/companies')).json<Company[]>()
    if (!entries.length) throw new Mismatch('entries', 'none')
    await divya.go('/blue-book?profile=all')
    await shows(main(page), `${entries.length} entries`)
    return `${entries.length} entries`
  })
  await check('Company logos load', async () => {
    const logos = page.locator('tbody img')
    const loaded = () => logos.evaluateAll((all) => all.filter((img) => (img as unknown as { naturalWidth: number }).naturalWidth > 0).length)
    for (let i = 0; i < 40 && !(await loaded()); i++) await page.waitForTimeout(250)
    const seen = await loaded()
    if (!seen) throw new Mismatch('at least one logo', 'none', page)
    return `${seen} so far on the first screen`
  })
}

export async function assistant({ check, open }: LiveVisit) {
  const divya = await open('divya')
  const { page } = divya
  const { on } = (await divya.api('GET', '/assistant')).json<AssistantStatus>()
  await divya.go('/assistant')

  if (!on) {
    await check('The assistant says it isn’t switched on, since there is no Claude key', async () => {
      await shows(main(page), 'The assistant isn’t switched on yet')
      return 'infra/README.md says how to add the key'
    })
    return
  }
  await check('The assistant answers from our data, piece by piece', async () => {
    const entries = (await divya.api('GET', '/bluebook/companies')).json<Company[]>()
    const right = entries.filter((c) => c.profile === 'quant' && (c.allBranches || c.depts.includes('ME'))).length
    const chat = page.getByRole('log')
    const reply = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/api/assistant'), { timeout: WAKING_MS })
    await page.getByRole('textbox').fill('How many quant entries in the Blue Book take mechanical students?')
    await page.getByRole('button', { name: 'Send', exact: true }).click()
    const started = Date.now()
    await reply
    // The headers come with the first piece, so a reply sent in one go would be finished by now.
    const inPieces = await chat.getAttribute('aria-busy')
    await page.getByRole('button', { name: 'Send', exact: true }).waitFor({ timeout: WAKING_MS })
    same(inPieces, 'true', 'still writing when the first piece arrived:')
    await shows(chat, new RegExp(`\\b${right}\\b`))
    return `${((Date.now() - started) / 1000).toFixed(1)} s for the whole reply`
  })
}

export async function competitions({ check, open }: LiveVisit) {
  const chitra = await open('chitra')
  const { page } = chitra
  const feed = (host: string) =>
    page.waitForResponse((r) => new URL(r.url()).hostname === host, { timeout: 12_000 }).then((r) => r.status(), () => 0)
  let feeds: Promise<number[]>

  await check('Competitions lists ours', async () => {
    const ours = (await chitra.api('GET', '/competitions')).json<{ title: string }[]>()
    if (!ours.length) throw new Mismatch('at least one listing', 'none')
    feeds = Promise.all([feed('codeforces.com'), feed('competeapi.vercel.app')])
    await chitra.go('/competitions')
    await page.getByLabel('Role', { exact: true }).selectOption('all')
    await shows(main(page), ours[0].title)
    return `${ours.length} listings`
  })
  for (const [i, name] of ['Codeforces', 'LeetCode'].entries()) {
    await check(`Contests from ${name} load`, async () => {
      const status = (await feeds)[i]
      if (status !== 200) throw new Mismatch(`${name}'s list`, status ? `it answered ${status}, so it may be down` : 'no answer from it', page)
      if (name === 'Codeforces') await page.waitForLoadState('networkidle')
      const problem = (await textOf(main(page))).includes(`${name} contests didn’t load`)
      if (problem) throw new Mismatch(`${name}'s contests`, `"${name} contests didn’t load"`, page)
    })
  }
}

export async function judge({ check, open }: LiveVisit) {
  const divya = await open('divya')
  const { page } = divya
  // None of these may need it.
  await page.route('https://ce.judge0.com/**', (route) => route.abort())
  const submit = () => page.getByRole('button', { name: 'Submit', exact: true }).click()
  const verdict = (text: RegExp) => main(page).getByText(text).first().waitFor({ timeout: JUDGE_MS })
  const solve = async (work: () => Promise<void>) => {
    await work()
    await verdict(/^(Accepted|Not accepted|Wrong answer|Your (code|query) was not run)$/i)
    await shows(main(page), 'Accepted')
  }

  await check('Python is downloaded from the site, and a solution in it is accepted', async () => {
    await divya.go('/practice/cp-pair-sum')
    await page.getByLabel('Language').selectOption('Python 3')
    await page.getByLabel(/^Code editor/).fill(SOLUTIONS['cp-pair-sum'].python!)
    await solve(submit)
    await shows(main(page), /Accepted (\d+) of \1 cases passed/)
  })
  await check('A SQL query runs in the browser itself, under the security rules', async () => {
    await divya.go('/practice/sql/sq-shortlisted-companies')
    await page.getByLabel('SQL query').fill(SQL_SOLUTIONS['sq-shortlisted-companies'])
    await solve(submit)
  })
  await check('JavaScript runs there too', async () => {
    await divya.go('/practice/cp-pair-sum')
    await page.getByLabel('Language').selectOption('JavaScript')
    await page.getByLabel(/^Code editor/).fill(SOLUTIONS['cp-pair-sum'].javascript!)
    await solve(submit)
  })
}

export async function saving({ check, open }: LiveVisit) {
  const [here, there] = [await open('asha'), await open('asha')]
  await check('Asha ticks a question, and it is ticked on her other browser as well, with the same streak', async () => {
    await here.go('/questions')
    const box = here.page.getByRole('checkbox', { name: /^Done: / }).first()
    const title = (await box.getAttribute('aria-label'))!
    await here.save('/me/items', () => box.click())
    await there.go('/questions')
    await there.page.getByRole('checkbox', { name: title, exact: true, checked: true }).waitFor()
    const streak = await streakOf(there.page)
    same(streak, await streakOf(here.page), 'streak')
    same(streak, '5', 'one day more than before,')
  })
  await check('A coding round with three programs of the longest length is saved, and opens again', async () => {
    const code = 'print("x")\n'.repeat(MAX_CODE).slice(0, MAX_CODE)
    const problems = [1, 2, 3].map((n) => ({ problemId: `p${n}`, title: `Problem ${n}`, submitted: { lang: 'python', code }, passed: 1, total: 2 }))
    const id = randomUUID()
    const round = { id, inChallenge: false, paperId: 'test-round', title: 'Test round', role: 'sde', minutes: 45, durationSecs: 60, problems }
    same((await here.api('POST', '/attempts', round)).status, 200, 'answer')
    same((await there.api('GET', `/attempts/${id}`)).json<Attempt>().problems, problems, 'the programs as they were sent:')
  })
}

export async function friends({ check, open, ids }: LiveVisit) {
  const [asha, bala] = [await open('asha'), await open('bala')]
  const press = (who: Person, name: string) => who.page.getByRole('button', { name, exact: true }).click()
  const row = (who: Person, name: string) => who.page.getByRole('row').filter({ hasText: name })

  await check('Asha finds Bala by roll number and sends a friend request', async () => {
    await asha.go('/friends')
    await asha.page.getByLabel('Find a student by name or roll number').fill(TESTERS.bala.roll)
    await press(asha, 'Add Bala Tester')
    await shows(main(asha.page), 'Request sent')
  })
  await check('He accepts, and each sees the other’s streak', async () => {
    await bala.go('/friends')
    await press(bala, 'Accept Asha Tester')
    await shows(row(bala, 'Asha Tester'), `${await streakOf(asha.page)} days`)
    await asha.page.reload()
    await shows(row(asha, 'Bala Tester'), `${await streakOf(bala.page)} days`)
  })
  // The checks on other students' data start with this request waiting.
  const chitra = await open('chitra')
  await chitra.api('POST', '/friends/requests', { userId: ids.asha })
  same((await asha.api('GET', '/friends')).json<FriendsOverview>().incoming.length, 1, 'requests waiting for Asha:')
}

export async function admin({ check, open, db, isLive }: LiveVisit) {
  const [divya, chitra] = [await open('divya'), await open('chitra')]
  const { page } = divya
  const tab = (name: string) => page.getByRole('tab', { name, exact: true }).click()
  const value = (measure: string) => page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: measure, exact: true }) }).getByRole('cell').first()

  await check('Divya, an admin for this test, sees how many students there are', async () => {
    await divya.go('/admin')
    await tab('People')
    const students = await countRows(db, users)
    await shows(main(page), new RegExp(`Students ${students.toLocaleString('en-IN')}\\b`))
    return `${students}, ${Object.keys(TESTERS).length} of them made by this test`
  })
  await check(isLive ? 'The Server tab shows numbers from CloudWatch' : 'The Server tab shows numbers', async () => {
    await tab('Server')
    const refresh = page.getByRole('button', { name: 'Refresh' })
    // It says "Reading…" until AWS has answered, which can take 20 seconds.
    await refresh.waitFor({ timeout: WAKING_MS })
    await shows(main(page), isLive ? 'from CloudWatch' : 'from this server’s memory')
    // CloudWatch runs a minute or two behind.
    const giveUpAt = Date.now() + 90_000
    const ready = async () => /^[1-9]/.test(await textOf(value('Requests'))) && !(await textOf(main(page))).includes('Not read')
    while (!(await ready()) && Date.now() < giveUpAt) {
      await page.waitForTimeout(5000)
      await refresh.click()
      await refresh.waitFor({ timeout: WAKING_MS })
    }
    if (!(await ready())) throw new Mismatch('a number for every measure', `"${(await textOf(main(page))).slice(0, 600)}"`, page)
    const [requests, errors] = [await textOf(value('Requests')), await textOf(value('Errors'))]
    return `${requests} requests in the last hour, errors: ${errors}`
  })
  await check('Chitra, a normal student, is refused', async () => {
    await chitra.go('/admin')
    await shows(main(chitra.page), 'Only admins can open this page')
    for (const path of ['/admin/people', '/admin/server?range=hour', '/forum/reports']) {
      same((await chitra.api('GET', path)).status, 403, `answer to ${path}`)
    }
  })
}
