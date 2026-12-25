import type { Page } from 'playwright-core'
import type { Challenge, FriendsOverview } from '@shared/contracts/friends'
import { gone, lacks, same, shows, textOf } from '../check'
import { misfits, opensAtTop } from '../fits'
import { PHONE, type Feature } from '../visit'

const ON_ITS_SIDE = { width: 740, height: 360 }

const press = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true }).tap()
const typeInto = (page: Page, label: string, text: string) => page.getByLabel(label, { exact: true }).fill(text)

/** Upright and on its side. */
async function fits(page: Page, what: string, within?: string) {
  for (const size of [ON_ITS_SIDE, PHONE]) {
    await page.setViewportSize(size)
    same(await misfits(page, within), [], `what is wrong with ${what}, ${size.width} wide:`)
  }
}

export const phonePeople: Feature = {
  name: 'People, on a phone',
  async run({ check, open, openSignedOut }) {
    await check('Esha creates an account, picks a role and sees it in the bar', async () => {
      const page = await openSignedOut(PHONE)
      await page.goto('/login')
      await press(page, 'Create an account')
      await typeInto(page, 'Roll number or institute email', 'zz24b105')
      await page.setViewportSize(ON_ITS_SIDE)
      await press(page, 'Send code')
      const note = page.getByText('Your code is')
      await note.waitFor()
      const { y } = (await page.getByRole('heading', { name: 'Check your email' }).boundingBox())!
      same(y >= 0 && y < ON_ITS_SIDE.height, true, 'with the phone on its side, the title of the next step in sight:')
      await fits(page, 'the page with the code')
      await typeInto(page, 'Code from the email', /\d{6}/.exec(await textOf(note))![0])
      await press(page, 'Continue')
      await typeInto(page, 'Full name', 'Esha Tester')
      await typeInto(page, 'Password', 'monsoon-tiffin-42')
      await fits(page, 'the page for a password')
      await press(page, 'Create account')
      await shows(page.getByRole('heading', { level: 1 }), 'Which roles are you preparing for?')
      await fits(page, 'the choice of roles')
      await page.getByRole('checkbox', { name: /^Quant/ }).tap()
      await press(page, 'Save and continue')
      await page.getByRole('dialog').getByRole('button', { name: 'Skip' }).tap()
      await opensAtTop(page, new Date().toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'Asia/Kolkata' }))
      await page.getByRole('button', { name: /^Preparing for Quant/ }).waitFor()
    })

    const asha = await open('asha', PHONE)
    const { page } = asha
    const main = page.getByRole('main')
    const dialog = page.getByRole('dialog')

    await check('Asha writes a post, edits it, comments, and deletes it', async () => {
      await asha.go('/forum')
      await press(page, 'New post')
      await typeInto(page, 'Title', 'Which bus goes to the Guindy test centre?')
      await typeInto(page, 'Body', 'Mine is at 8 am.')
      await dialog.getByRole('button', { name: 'Post', exact: true }).tap()
      await shows(page.getByRole('heading', { level: 1 }), 'Which bus goes')
      await page.getByLabel('Write an answer or a comment').tap()
      await fits(page, 'the box for a comment')
      await page.getByLabel('Write an answer or a comment').fill('The 5E, from the main gate.')
      await press(page, 'Comment')
      await shows(main, '1 comment')
      await press(page, 'Actions for this post')
      await fits(page, 'the menu of the post')
      await press(page, 'Edit')
      await typeInto(page, 'Title', 'Which bus goes to the test centre?')
      await press(page, 'Save changes')
      await gone(dialog, 'dialog')
      await press(page, 'Actions for this post')
      await press(page, 'Delete')
      await press(page, 'Delete post')
      await shows(page.getByRole('heading', { level: 1 }), 'Forum')
    })
    await check('A long thread stays readable: the eighth reply to a reply is still wide enough', async () => {
      const post = (await asha.api('POST', '/forum/posts', {
        title: 'A long argument', body: 'About estimates.', topic: 'general', flair: 'Discussion', isAnonymous: false,
      })).json<{ id: string }>()
      let parentId: string | null = null
      for (let i = 1; i <= 8; i++) {
        const body = `Reply ${i}, with enough words in it to need more than one line on a phone.`
        parentId = (await asha.api('POST', `/forum/posts/${post.id}/comments`, { parentId, body, isAnonymous: false })).json<{ id: string }>().id
      }
      await asha.go(`/forum/${post.id}`)
      const last = page.getByText('Reply 8,')
      await last.waitFor()
      same((await last.boundingBox())!.width > PHONE.width * 0.6, true, 'more than 60% of the screen:')
      await fits(page, 'the thread')
    })
    await check('Someone waiting to be accepted is above her friends, and she accepts', async () => {
      await asha.go('/friends')
      await shows(main, 'Requests for you')
      const y = async (name: string) => (await page.getByRole('heading', { name }).boundingBox())!.y
      same((await y('Requests for you')) < (await y('Your friends')), true, 'the request first:')
      await press(page, 'Accept Chitra Tester')
      await page.getByRole('button', { name: 'Challenge Chitra Tester' }).waitFor()
    })
    await check('Bala challenges her: the popup fits, leaves the menu alone, and Accept leads to the start page', async () => {
      const bala = await open('bala', PHONE)
      const id = (await bala.api('GET', '/friends')).json<FriendsOverview>().friends.find((f) => f.name === 'Asha Tester')!.id
      await bala.api('POST', '/friends/challenges', { opponentId: id, examId: 'e4', startsInMins: 0 })
      const popup = page.getByRole('region', { name: 'Challenges' })
      await asha.go('/profile')
      await shows(popup, 'Bala Tester challenged you')
      await fits(page, 'the popup', 'section[aria-label="Challenges"]')
      await press(page, /^Menu/)
      same(await misfits(page, '#menu'), [], 'what is wrong with the menu:')
      await press(page, /^Menu/)
      await popup.getByRole('button', { name: 'Accept' }).tap()
      await shows(main, 'Your 20 minutes begin when you press Start')
      await fits(page, 'the start page')
      const [challenge] = (await asha.api('GET', '/friends/challenges')).json<Challenge[]>()
      same(challenge.status, 'accepted', 'the challenge:')
    })
    await check('Where the browser can’t make a notification, there is no switch for it', async () => {
      // As in Chrome on Android. Here it is Chrome on a computer, which can.
      await page.addInitScript(`Notification = class { static permission = 'default'; constructor() { throw new TypeError('Illegal constructor') } }`)
      await asha.go('/friends?tab=challenges')
      await shows(main, 'Past')
      await lacks(main, 'notifications')
      await asha.go('/profile')
      await shows(main, 'This browser can’t show notifications. Challenges still appear on the site.')
    })
  },
}
