import type { Thread } from '@shared/contracts/forum'
import { lacks, Mismatch, same, shows } from '../check'
import { TESTERS } from '../people'
import type { Feature, Person } from '../visit'

const NAMED = 'Is a 100% score enough, or C++ too?'
const SECRET = 'My first interview went badly'

const main = (who: Person) => who.page.getByRole('main')
const topOf = (who: Person) => who.page.getByRole('article')

async function write(who: Person, title: string, body: string, anonymously = false) {
  await who.go('/forum')
  await who.page.getByRole('button', { name: 'New post' }).click()
  const form = who.page.getByRole('dialog')
  await form.getByLabel('Title').fill(title)
  await form.getByLabel('Body').fill(body)
  if (anonymously) await form.getByLabel('Post anonymously').check()
  await form.getByRole('button', { name: 'Post', exact: true }).click()
  await shows(who.page.getByRole('heading', { level: 1 }), title)
  return new URL(who.page.url()).pathname.split('/').pop()!
}

export const forum: Feature = {
  name: 'Forum',
  async run({ check, open }) {
    const [asha, bala, chitra, divya] = await Promise.all([open('asha'), open('bala'), open('chitra'), open('divya')])
    const comment = (who: Person, text: string) => who.page.getByRole('listitem').filter({ hasText: text }).last()
    let post = ''
    let secret = ''

    await check('Asha posts a question, and it counts toward today', async () => {
      post = await write(asha, NAMED, 'One page or two for a third year?')
      await shows(topOf(asha), 'You · just now')
      await shows(asha.page.getByLabel('Streak'), '1 done today')
    })
    await check('Bala finds it by searching, with her name on it', async () => {
      await bala.go('/forum')
      await bala.page.getByLabel('Search posts').fill('100% C++ enough,')
      await bala.page.getByRole('link', { name: NAMED }).click()
      await shows(topOf(bala), 'Asha Tester (ZZ24B101)')
    })
    await check('Bala comments and Asha replies to him', async () => {
      await bala.page.getByLabel('Write an answer or a comment').fill('One page is enough.')
      await bala.page.getByRole('button', { name: 'Comment', exact: true }).click()
      await shows(comment(bala, 'One page is enough.'), 'You')
      await asha.page.reload()
      await comment(asha, 'One page is enough.').getByRole('button', { name: 'Reply' }).click()
      await asha.page.getByLabel('Reply to Bala Tester').fill('Thank you, that helps.')
      await asha.page.getByRole('button', { name: 'Reply', exact: true }).last().click()
      await bala.page.reload()
      await shows(comment(bala, 'Thank you, that helps.'), 'Asha Tester (ZZ24B101)')
      await shows(main(bala), '2 comments')
    })
    await check('Bala votes it up, and Asha sees a score of 1 and karma of 1', async () => {
      await bala.save('/forum/votes', () => bala.page.getByRole('button', { name: 'Upvote' }).first().click())
      await asha.page.reload()
      await topOf(asha).waitFor()
      same((await asha.api('GET', `/forum/posts/${post}`)).json<Thread>().post.score, 1, 'score')
      await asha.go('/profile')
      await shows(main(asha), 'Karma 1')
    })

    await check('Chitra posts anonymously, and it doesn’t count toward today, which friends could notice', async () => {
      secret = await write(chitra, SECRET, 'Did yours get better with practice?', true)
      await shows(topOf(chitra), 'You, anonymously')
      await shows(chitra.page.getByLabel('Streak'), 'No streak right now')
    })
    await check('Bala sees it from "Anonymous", and answers it', async () => {
      await bala.go(`/forum/${secret}`)
      await shows(topOf(bala), 'Anonymous · just now')
      await bala.page.getByLabel('Write an answer or a comment').fill('Mine did, after three.')
      await bala.page.getByRole('button', { name: 'Comment', exact: true }).click()
      await shows(main(bala), '1 comment')
    })
    await check('When Chitra replies on her own post, she starts out anonymous there too', async () => {
      await chitra.page.reload()
      await comment(chitra, 'Mine did, after three.').getByRole('button', { name: 'Reply' }).click()
      same(await chitra.page.getByLabel('Post anonymously').last().isChecked(), true, 'post anonymously is ticked:')
      await chitra.page.getByLabel('Reply to Bala Tester').fill('Good to know.')
      await chitra.page.getByRole('button', { name: 'Reply', exact: true }).last().click()
      await shows(comment(chitra, 'Good to know.'), 'You, anonymously')
    })
    await check('Bala reports it', async () => {
      await bala.page.getByRole('button', { name: 'Report post' }).click()
      const form = bala.page.getByRole('dialog')
      await form.getByLabel('Made-up experience').check()
      await form.getByRole('button', { name: 'Send report' }).click()
      await shows(topOf(bala), 'You reported this post')
    })
    await check("Divya, an admin, sees the report but not who wrote the post or who reported it", async () => {
      await divya.go('/admin')
      const row = divya.page.getByRole('listitem').filter({ hasText: SECRET })
      await shows(row, 'Anonymous · ')
      await shows(row, '1 report: Made-up experience')
      await lacks(main(divya), /Chitra|ZZ24B103/i)
      await divya.go(`/forum/${secret}`)
      await shows(topOf(divya), 'Anonymous · ')
      await lacks(main(divya), /Chitra|ZZ24B103/i)
    })
    await check('Chitra’s name, roll number and id are in none of the API’s raw answers to Divya', async () => {
      const { id } = (await chitra.api('GET', '/me')).json<{ profile: { id: string } }>().profile
      for (const path of [`/forum/posts/${secret}`, '/forum/posts?range=all', '/forum/posts?q=interview', '/forum/reports']) {
        const { text } = await divya.api('GET', path)
        if (!text.includes(SECRET)) throw new Mismatch(`her post in ${path}`, text)
        const found = [id, TESTERS.chitra.name, TESTERS.chitra.roll].find((s) => text.toLowerCase().includes(s.toLowerCase()))
        if (found) throw new Mismatch(`nothing about Chitra in ${path}`, `"${found}"`)
      }
    })

    await check('Divya deletes it, and its page says it is gone', async () => {
      await divya.go('/admin')
      const row = divya.page.getByRole('listitem').filter({ hasText: SECRET })
      await row.getByRole('button', { name: 'Delete post' }).click()
      await divya.save('/forum/posts', () => row.getByRole('button', { name: 'Delete for good?' }).click())
      await bala.page.reload()
      await shows(main(bala), 'There is no post at this address')
    })
    await check('Bala deletes his comment, and the reply to it stays', async () => {
      await bala.go(`/forum/${post}`)
      await comment(bala, 'One page is enough.').waitFor()
      const mine = bala.page.getByRole('listitem').filter({ hasText: 'One page is enough.' }).first()
      await mine.getByRole('button', { name: 'Actions for this comment' }).click()
      await mine.getByRole('button', { name: 'Delete' }).click()
      await bala.page.getByRole('dialog').getByRole('button', { name: 'Delete comment' }).click()
      await shows(main(bala), 'This comment was removed.')
      await shows(main(bala), 'Thank you, that helps.')
      await lacks(main(bala), 'One page is enough.')
    })
    await check('Asha deletes her own post', async () => {
      await asha.go(`/forum/${post}`)
      await asha.page.getByRole('button', { name: 'Actions for this post' }).click()
      await asha.page.getByRole('button', { name: 'Delete' }).click()
      await asha.page.getByRole('dialog').getByRole('button', { name: 'Delete post' }).click()
      await shows(asha.page.getByRole('heading', { level: 1 }), 'Forum')
      const posts = (await bala.api('GET', '/forum/posts?range=all')).json<{ title: string }[]>()
      same(posts.filter((p) => p.title === NAMED).length, 0, 'posts with that title:')
    })
  },
}
