/// <reference lib="dom" />
import type { Page } from 'playwright-core'
import { Mismatch, same, shows } from '../check'
import { PHONE, type Feature } from '../visit'

/** Joins when she signs in. */
const ROLL = 'zz24b107'
const POST = 'How long is the Quadeye test?'

const WRONG = `var twoSum = function (nums, target) {
return [0, 1]`
const RIGHT = `var twoSum = function (nums, target) {
const seen = new Map()
for (const [i, n] of nums.entries()) {
if (seen.has(target - n)) return [seen.get(target - n), i]
seen.set(n, i)`

type Role = Parameters<Page['getByRole']>[0]

/** Everything here goes through these, so nothing is clicked, filled in or given the focus by the test. */
function hands(page: Page) {
  const press = async (...keys: string[]) => {
    for (const key of keys) await page.keyboard.press(key)
  }
  const type = (text: string) => page.keyboard.type(text)

  /** The focus must be on it, drawn, and inside the window. */
  const on = async (role: Role, name: string | RegExp) => {
    const what = page.getByRole(role, { name, exact: true })
    const isThere = () => what.evaluateAll((all) => all.some((el) => el.matches(':focus-visible')))
    const until = Date.now() + 5000
    while (!(await isThere())) {
      if (Date.now() > until) throw new Mismatch(`the focus on ${role} "${String(name)}"`, `it is on ${await at()}`, page)
      await page.waitForTimeout(50)
    }
    same(await inWindow(), true, `the focused ${role} "${String(name)}" is inside the window:`)
  }
  const at = () =>
    page.evaluate<string>(`(() => {
      const el = document.activeElement
      return el === document.body ? 'nothing' : '"' + (el.ariaLabel || el.textContent || el.tagName).trim().slice(0, 60) + '"'
    })()`)
  const inWindow = () =>
    page.evaluate<boolean>(`(() => {
      const { top, bottom, left, right } = document.activeElement.getBoundingClientRect()
      return bottom > 0 && top < innerHeight && right > 0 && left < innerWidth
    })()`)

  const inEditor = () => page.locator('textarea:focus[aria-label^="Code editor"]').count()

  /** Presses Tab until the focus is there. It goes round the page, and out of the code editor the way its name tells. */
  const tabTo = async (role: Role, name: string | RegExp, tab: 'Tab' | 'Shift+Tab' = 'Tab') => {
    const what = page.getByRole(role, { name, exact: true })
    await what.first().waitFor()
    for (let i = 0; i < 150; i++) {
      if (await inEditor()) await press('Escape')
      await press(tab)
      if (await what.evaluateAll((all) => all.some((el) => el === document.activeElement))) return on(role, name)
    }
    throw new Mismatch(`to reach ${role} "${String(name)}" with Tab`, `the focus stays on ${await at()}`, page)
  }
  const enter = async (role: Role, name: string | RegExp, tab?: 'Shift+Tab') => {
    await tabTo(role, name, tab)
    await press('Enter')
  }
  return { press, type, on, at, tabTo, enter }
}

export const keyboard: Feature = {
  name: 'By keyboard, without a mouse',
  async run({ check, open, openSignedOut }) {
    const page = await openSignedOut()
    const { press, type, on, tabTo, enter } = hands(page)
    const main = page.getByRole('main')
    const dialog = page.getByRole('dialog')
    const title = page.getByRole('heading', { level: 1 })

    /** Next to where they were, and not at the top of the page again. */
    const onComment = async (text: string) => {
      const focused = page.locator('li > :focus')
      await shows(focused, text)
    }
    const onPage = async () => same(await page.locator('#content:focus').count(), 1, 'focus on the page, not lost:')

    /** Replaces all of the code. The brackets close by themselves. */
    const write = async (code: string) => {
      await tabTo('textbox', /^Code editor/)
      await press('ControlOrMeta+a')
      await type(code)
    }

    await check('Hema signs in, picks a role, and closes the tour with Escape', async () => {
      await page.goto('/login')
      await on('textbox', 'Roll number or institute email')
      await type(ROLL)
      await enter('button', 'Sign in')
      await shows(title, 'Which roles are you preparing for?')
      await tabTo('checkbox', /^SDE/)
      await press('Space')
      await enter('button', 'Save and continue')
      await shows(dialog, '1 of 8')
      await press('Enter')
      await shows(dialog, '2 of 8')
      await press('Escape')
      await dialog.waitFor({ state: 'detached' })
      await onPage()
    })
    await check('She searches for Pair Sum and opens it', async () => {
      await enter('link', 'Practice', 'Shift+Tab')
      await tabTo('searchbox', 'Search practice')
      await type('pair sum')
      await enter('link', /^Pair Sum/)
      await shows(title, 'Pair Sum')
    })
    await check('A wrong answer is marked wrong, and Tab leaves the editor again', async () => {
      await write(WRONG)
      await enter('button', 'Submit')
      await shows(main, 'Wrong answer')
    })
    await check('The right answer is accepted', async () => {
      await write(RIGHT)
      // Below the bracket that ends the loop.
      await press('ArrowDown', 'End')
      await type('\nreturn []')
      await enter('button', 'Submit')
      await shows(page.getByRole('status'), 'Accepted. Counted toward today.')
    })

    await check('She goes to the forum and writes a post. Escape closes the form and leaves her at its button', async () => {
      await enter('link', 'Practice')
      await shows(title, 'Practice')
      await enter('link', 'Forum')
      await enter('button', 'New post')
      await dialog.waitFor()
      await press('Escape')
      await on('button', 'New post')
      await press('Enter')
      await tabTo('textbox', 'Title')
      await type(POST)
      await tabTo('textbox', 'Body')
      await type('Mine is on Friday.')
      await enter('button', 'Post')
      await shows(title, POST)
      await onPage()
    })
    await check('She votes, comments and replies, and the focus goes to what she has just sent', async () => {
      await tabTo('button', 'Upvote')
      await press('Space')
      await shows(page.getByLabel('About this post'), 'Votes 1')
      await on('button', 'Upvote')
      await tabTo('textbox', 'Write an answer or a comment')
      await type('Two hours, says the mail.')
      await enter('button', 'Comment')
      await onComment('Two hours, says the mail.')
      await enter('button', 'Reply')
      await on('textbox', /^Reply to/)
      await press('Escape')
      await on('button', 'Reply')
      await press('Enter')
      await type('With a break.')
      await press('ControlOrMeta+Enter')
      await onComment('With a break.')
    })
    await check('She edits her reply and deletes it, and goes on from the comment beside it', async () => {
      await enter('button', 'Actions for this comment')
      await enter('button', 'Edit')
      await on('textbox', 'Edit your comment')
      await type(' Bring water.')
      await enter('button', 'Save')
      await onComment('With a break. Bring water.')
      await enter('button', 'Actions for this comment')
      await enter('button', 'Delete')
      await dialog.waitFor()
      await press('Escape')
      await on('button', 'Actions for this comment')
      await press('Enter')
      await enter('button', 'Delete')
      await enter('button', 'Delete comment')
      await shows(main, '1 comment')
      await onComment('Two hours, says the mail.')
    })
    await check('She edits the post, then deletes it', async () => {
      await enter('button', 'Actions for this post', 'Shift+Tab')
      await enter('button', 'Edit')
      await tabTo('textbox', 'Title')
      await press('End')
      await type(' Asking for tomorrow')
      await enter('button', 'Save changes')
      await shows(title, `${POST} Asking for tomorrow`)
      await on('button', 'Actions for this post')
      await press('Enter')
      await enter('button', 'Delete')
      await enter('button', 'Delete post')
      await shows(title, 'Forum')
      await onPage()
    })
    await check('She asks Bala to be friends, hears that it was sent, and takes it back', async () => {
      await enter('link', 'Friends')
      await tabTo('textbox', 'Find a student by name or roll number')
      await type('zz24b102')
      await enter('button', 'Add Bala Tester')
      await shows(page.getByRole('status'), 'Request sent to Bala Tester.')
      await shows(page.locator('li:focus'), 'Bala Tester')
      await enter('button', 'Cancel the request to Bala Tester')
      await shows(page.getByRole('status'), 'Request cancelled.')
      await onPage()
    })
    await check('In her profile a wrong CGPA puts her back in its field, and the arrow keys choose the theme', async () => {
      await enter('button', /^Account: /, 'Shift+Tab')
      await enter('link', 'Profile and settings')
      await tabTo('textbox', 'CGPA')
      await type('77')
      await enter('button', 'Save changes')
      await shows(page.getByRole('alert').filter({ hasText: 'CGPA' }), 'from 0 to 10')
      await on('textbox', 'CGPA')
      await press('ControlOrMeta+a')
      await type('7.7')
      await press('Enter')
      await shows(main, 'Saved')
      await tabTo('radio', 'Device')
      await press('ArrowRight', 'ArrowRight')
      await on('radio', 'Dark')
      same(await page.evaluate('document.documentElement.dataset.theme'), 'dark', 'the theme:')
    })
    await check('Asha accepts Chitra and challenges her', async () => {
      const asha = await open('asha')
      const by = hands(asha.page)
      await asha.go('/friends')
      await by.enter('button', 'Accept Chitra Tester')
      await shows(asha.page.getByRole('status'), 'You and Chitra Tester are friends now.')
      same((await by.at()) !== 'nothing', true, 'the focus is somewhere:')
      await by.enter('button', 'Challenge Chitra Tester')
      await by.tabTo('radio', 'Now')
      await by.press('ArrowRight')
      await by.enter('button', 'Send challenge')
      await shows(asha.page.getByRole('main'), 'Before you start')
      await asha.page.locator('#content:focus').waitFor()
    })
    await check('On a phone with a keyboard she posts and comments too', async () => {
      const chitra = await open('chitra', PHONE)
      const by = hands(chitra.page)
      await chitra.go('/')
      await by.enter('button', /^Menu/)
      await by.enter('link', /^Forum/)
      await by.enter('button', 'New post')
      await by.tabTo('textbox', 'Title')
      await by.type('Which lab has the quiet corner?')
      await by.tabTo('textbox', 'Body')
      await by.type('For a mock exam.')
      await by.enter('button', 'Post')
      await shows(chitra.page.getByRole('heading', { level: 1 }), 'Which lab has the quiet corner?')
      await by.tabTo('textbox', /^Write a/)
      await by.type('The one on the second floor.')
      await by.enter('button', 'Comment')
      await shows(chitra.page.locator('li > :focus'), 'The one on the second floor.')
    })
  },
}
