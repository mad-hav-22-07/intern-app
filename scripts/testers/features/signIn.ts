import type { Page } from 'playwright-core'
import { same, shows, textOf } from '../check'
import { QUESTIONS } from '../paper'
import type { Feature } from '../visit'

const ROLL = 'zz24b105'
const FIRST = 'monsoon-tiffin-42'
const SECOND = 'velachery-train-77'

/** On a laptop the page shows the code, because no email is sent. */
async function codeOn(page: Page) {
  const note = page.getByText('Your code is')
  await note.waitFor()
  return /\d{6}/.exec(await textOf(note))![0]
}

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()
const typeInto = (page: Page, label: string, text: string) => page.getByLabel(label, { exact: true }).fill(text)

const openAccount = (page: Page) => page.getByRole('button', { name: /^Account: / }).click()

async function logOut(page: Page) {
  await openAccount(page)
  await press(page, 'Log out')
  await page.getByRole('dialog').getByRole('button', { name: 'Log out' }).click()
  await shows(page.getByRole('heading'), 'Sign in')
}

export const signIn: Feature = {
  name: 'Sign-up and sign-in',
  async run({ check, openSignedOut }) {
    const page = await openSignedOut()
    const heading = page.getByRole('heading')
    const alert = page.getByRole('alert')
    let code = ''

    await check('A visitor who opens a page is asked to sign in', async () => {
      await page.goto('/forum')
      await shows(heading, 'Sign in')
    })
    await check('On a phone the whole form shows without scrolling, and the narrowest one doesn’t scroll sideways', async () => {
      const phone = await openSignedOut({ width: 390, height: 844 })
      for (const path of ['/login', '/reset-password']) {
        await phone.goto(path)
        await phone.getByRole('heading').waitFor()
        await phone.setViewportSize({ width: 390, height: 844 })
        for (const name of path === '/login' ? ['Sign in', 'Create an account'] : ['Send code']) {
          const { y, height } = (await phone.getByRole('button', { name, exact: true }).boundingBox())!
          same(y > 0 && y + height <= 844, true, `"${name}" is inside a 390 by 844 window:`)
        }
        await phone.setViewportSize({ width: 320, height: 640 })
        same(await phone.evaluate('document.documentElement.scrollWidth'), 320, `width of ${path} on a 320 wide phone:`)
      }
      await phone.context().close()
    })
    await check('An address that isn’t an institute one is refused', async () => {
      await press(page, 'Create an account')
      await typeInto(page, 'Roll number or institute email', 'someone@gmail.com')
      await press(page, 'Send code')
      await shows(alert, 'limited to @smail.iitm.ac.in')
    })
    await check('Esha, a new student, asks for a code', async () => {
      await typeInto(page, 'Roll number or institute email', ROLL)
      await press(page, 'Send code')
      code = await codeOn(page)
    })
    await check('Her phone drops the page while she reads the email, and it opens at the code again', async () => {
      await page.reload()
      await shows(heading, 'Check your email')
      await shows(page.getByRole('main'), `${ROLL}@smail.iitm.ac.in`)
    })
    await check('A wrong code is refused', async () => {
      await typeInto(page, 'Code from the email', code === '111111' ? '222222' : '111111')
      await press(page, 'Continue')
      await shows(alert, 'That code isn’t right')
    })
    await check('The right code lets her choose a name and password', async () => {
      await typeInto(page, 'Code from the email', code)
      await press(page, 'Continue')
      await shows(heading, 'Choose a name and password')
    })
    await check('A weak password is refused', async () => {
      await typeInto(page, 'Full name', 'Esha Tester')
      await typeInto(page, 'Password', 'short')
      await press(page, 'Create account')
      await shows(alert, 'doesn’t meet the rules')
    })
    await check('A good one creates the account and signs her in', async () => {
      await typeInto(page, 'Password', FIRST)
      await press(page, 'Create account')
      // She asked for the forum before signing in, so that is where she lands.
      await shows(heading, 'Forum')
    })
    await check('Her profile has her name and roll number', async () => {
      await openAccount(page)
      await page.getByRole('link', { name: 'Profile and settings' }).click()
      await shows(heading, 'Profile and settings')
      await shows(page.getByRole('main'), 'Esha Tester · ZZ24B105')
      await shows(page.getByRole('main'), `${ROLL.toUpperCase()} · ${ROLL}@smail.iitm.ac.in`)
    })
    await check('Logging out closes the site to her', async () => {
      await logOut(page)
      await page.goto('/profile')
      await shows(heading, 'Sign in')
    })
    await check('A wrong password is refused', async () => {
      await typeInto(page, 'Roll number or institute email', ROLL)
      await typeInto(page, 'Password', 'not-my-password-1')
      await press(page, 'Sign in')
      await shows(alert, 'email and password don’t match')
    })
    await check('The right password signs her in again', async () => {
      await typeInto(page, 'Password', FIRST)
      await press(page, 'Sign in')
      await shows(heading, 'Profile and settings')
    })
    await check('Her sign-in ends in the middle of a paper, and after signing in she goes on with it', async () => {
      const main = page.getByRole('main')
      await page.goto('/mock-exam?paper=e4&role=consult')
      await press(page, 'Start')
      await main.locator('button[aria-pressed]').filter({ hasText: /^A/ }).click()
      await shows(main, `1 of ${QUESTIONS} answered`)
      await page.evaluate("localStorage.setItem('ipd.login.v1', 'one that has ended')")
      await page.reload()
      await shows(heading, 'Sign in')
      await typeInto(page, 'Roll number or institute email', ROLL)
      await typeInto(page, 'Password', FIRST)
      await press(page, 'Sign in')
      await shows(main, `1 of ${QUESTIONS} answered`)
      await press(page, 'Submit paper')
      await page.getByRole('dialog').getByRole('button', { name: 'Submit', exact: true }).click()
      await main.getByText('questions right').waitFor()
    })
    await check('Forgotten password: a code lets her set a new one', async () => {
      await logOut(page)
      await typeInto(page, 'Roll number or institute email', ROLL)
      await press(page, 'Forgot password?')
      await shows(heading, 'Reset your password')
      await press(page, 'Send code')
      code = await codeOn(page)
      await page.reload()
      await typeInto(page, 'Code from the email', code)
      await typeInto(page, 'New password', SECOND)
      await press(page, 'Set password and sign in')
      await shows(heading, 'Which roles are you preparing for?')
    })
    await check('After that the old password stops working and the new one works', async () => {
      await logOut(page)
      await typeInto(page, 'Roll number or institute email', ROLL)
      await typeInto(page, 'Password', FIRST)
      await press(page, 'Sign in')
      await shows(alert, 'email and password don’t match')
      await typeInto(page, 'Password', SECOND)
      await press(page, 'Sign in')
      await shows(heading, 'Which roles are you preparing for?')
    })
  },
}
