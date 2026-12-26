import type { Page } from 'playwright-core'
import { Mismatch, same, shows } from '../check'
import { misfits } from '../fits'
import { PHONE, type Feature } from '../visit'

const choice = (page: Page, name: 'Light' | 'Dark' | 'Device') => page.getByRole('main').getByRole('radio', { name })
const pick = (page: Page, name: string) => page.getByRole('main').getByText(name, { exact: true }).click()

/** The page itself, as a student sees it: not only what the site believes it shows. */
async function looks(page: Page, wanted: 'light' | 'dark') {
  const isDark = 'getComputedStyle(document.body).backgroundColor.match(/\\d+/g).every((part) => part < 60)'
  await page.waitForFunction(`document.body && ${isDark} === ${wanted === 'dark'}`).catch(() => {
    throw new Mismatch(`a ${wanted} page`, 'the other one', page)
  })
}

export const theme: Feature = {
  name: 'Light and dark',
  async run({ check, open, openSignedOut }) {
    const asha = await open('asha')
    const { page } = asha
    const account = page.getByRole('button', { name: /^Account: / })

    await check('On a light laptop the site is light, and her profile says it follows the device', async () => {
      await asha.go('/profile')
      await choice(page, 'Device').and(page.locator(':checked')).waitFor()
      await looks(page, 'light')
    })
    await check('The laptop turns dark in the evening, and the open page follows. Light then keeps it light', async () => {
      await page.emulateMedia({ colorScheme: 'dark' })
      await looks(page, 'dark')
      await pick(page, 'Light')
      await looks(page, 'light')
      await page.reload()
      await looks(page, 'light')
      await page.emulateMedia({ colorScheme: 'light' })
    })
    await check('She chooses Dark in the account menu, which stays open, and her other tab turns dark too', async () => {
      const other = await page.context().newPage()
      await other.goto('/forum')
      await looks(other, 'light')
      await account.click()
      await page.getByRole('complementary').getByText('Dark', { exact: true }).click()
      await looks(page, 'dark')
      await page.getByRole('button', { name: 'Log out' }).waitFor()
      await looks(other, 'dark')
      await other.close()
    })
    await check('Printed, her dark page is light, and it is dark again after that', async () => {
      await page.emulateMedia({ media: 'print' })
      await looks(page, 'light')
      await page.emulateMedia({ media: 'screen' })
      await looks(page, 'dark')
    })
    await check('After a reload the page is dark before the site’s own code has arrived', async () => {
      let arrive = () => {}
      const held = new Promise<void>((done) => (arrive = done))
      const code = /\/assets\/.*\.js$/
      await page.route(code, async (route) => {
        await held
        await route.continue()
      })
      await page.reload({ waitUntil: 'commit' })
      await looks(page, 'dark')
      same(await page.locator('#root > *').count(), 0, 'parts of the site drawn by then:')
      same(await page.locator('[name="theme-color"]').getAttribute('content'), '#2a1b22', 'the bar above the page:')
      arrive()
      await choice(page, 'Dark').and(page.locator(':checked')).waitFor()
      await looks(page, 'dark')
      await page.unroute(code)
    })
    await check('She logs out, and the sign-in page is dark. There she goes back to Device with the keyboard', async () => {
      await account.click()
      await page.getByRole('button', { name: 'Log out' }).click()
      await page.getByRole('dialog').getByRole('button', { name: 'Log out' }).click()
      await shows(page.getByRole('heading'), 'Sign in')
      await looks(page, 'dark')
      await choice(page, 'Dark').focus()
      await page.keyboard.press('ArrowRight')
      await looks(page, 'light')
      await page.reload()
      await choice(page, 'Device').and(page.locator(':checked')).waitFor()
      await looks(page, 'light')
    })
    await check('On a phone all three can be pressed with a finger, signed out and in the menu', async () => {
      const visitor = await openSignedOut(PHONE)
      await visitor.goto('/login')
      await choice(visitor, 'Dark').waitFor()
      same(await misfits(visitor), [], 'what is wrong with the sign-in page:')
      const bala = await open('bala', PHONE)
      await bala.go('/')
      await bala.page.getByRole('button', { name: /^Menu/ }).tap()
      await bala.page.getByRole('button', { name: /^Account: / }).tap()
      await bala.page.locator('#menu').getByText('Dark', { exact: true }).tap()
      await looks(bala.page, 'dark')
      same(await misfits(bala.page, '[role="radiogroup"]'), [], 'what is wrong with the choice in the menu:')
    })
  },
}
