import type { ForumComment, ForumPost } from '@shared/contracts/forum'
import type { FriendsOverview } from '@shared/contracts/friends'
import type { Me } from '@shared/contracts/me'
import { Mismatch, same, shows } from '../check'
import type { Feature, Person } from '../visit'

const meOf = async (who: Person) => (await who.api('GET', '/me')).json<Me>()

export const privacy: Feature = {
  name: "Other students' data",
  async run({ check, open, api }) {
    const [asha, bala, chitra] = await Promise.all([open('asha'), open('bala'), open('chitra')])
    const before = await meOf(asha)
    const her = before.profile

    await check('Without a login the API answers nothing', async () => {
      for (const path of ['/me', '/friends', '/forum/posts', '/bluebook/companies', '/assistant', '/feedback', '/interviews', '/exams', '/attempts', '/competitions', '/admin/people']) {
        same((await fetch(`${api}/api${path}`)).status, 401, `answer to ${path}`)
      }
    })
    await check('Chitra isn’t Asha’s friend, so she can’t open Asha’s page', async () => {
      await chitra.go(`/friends/${her.id}`)
      await shows(chitra.page.getByRole('main'), 'You’re not friends with this student')
      same((await chitra.api('GET', `/friends/${her.id}`)).status, 404, 'answer')
    })
    await check("Bala is her friend, and still never gets her email, year or CGPA", async () => {
      for (const path of [`/friends/${her.id}`, '/friends', '/friends/people?q=asha', '/friends/leaderboard?range=week', '/forum/posts?range=all']) {
        const { status, text } = await bala.api('GET', path)
        same(status, 200, `answer to ${path}`)
        const found = ['smail.iitm', her.cgpa, her.year, 'cgpa'].find((secret) => text.includes(secret))
        if (found) throw new Mismatch(`nothing private in ${path}`, `"${found}"`)
      }
    })
    await check('Bala can’t change her profile or progress by naming her in a request', async () => {
      const forged = { id: her.id, userId: her.id, rollNo: her.rollNo }
      await bala.api('PATCH', '/me/profile', { ...forged, name: 'Changed by Bala' })
      await bala.api('PATCH', '/me/settings', { ...forged, dailyGoal: 9 })
      await bala.api('PUT', '/me/items', { ...forged, kind: 'problem', ids: ['cp-room-booking'], done: false, log: true })
      await bala.api('POST', '/me/activity', { ...forged, kind: 'manual' })
      same(await meOf(asha), before, 'her account as it was:')
      same((await meOf(bala)).profile.name, 'Changed by Bala', 'only his own name changed:')
    })
    await check('Bala can’t make himself an admin', async () => {
      await bala.api('PATCH', '/me/profile', { isAdmin: true, is_admin: true, name: 'Bala Tester' })
      same((await meOf(bala)).profile.isAdmin, false, 'admin:')
    })
    await check('Bala can’t edit or delete her post or comment, and has no button for the post', async () => {
      const input = { title: 'A post by Asha', body: 'Only Asha may change this.', topic: 'general', flair: 'Discussion', isAnonymous: false }
      const post = (await asha.api('POST', '/forum/posts', input)).json<ForumPost>()
      const { isAnonymous: _, ...edit } = input
      const path = `/forum/posts/${post.id}`
      same((await bala.api('PATCH', path, { ...edit, title: 'Changed by Bala' })).status, 404, 'answer to an edit')
      same((await bala.api('DELETE', path)).status, 404, 'answer to a delete')
      const comment = (await asha.api('POST', `${path}/comments`, { parentId: null, body: 'Also hers.', isAnonymous: false })).json<ForumComment>()
      same((await bala.api('PATCH', `/forum/comments/${comment.id}`, { body: 'Changed by Bala' })).status, 404, 'answer to editing her comment')
      same((await bala.api('DELETE', `/forum/comments/${comment.id}`)).status, 404, 'answer to deleting her comment')
      await bala.go(`/forum/${post.id}`)
      await shows(bala.page.getByRole('heading', { level: 1 }), 'A post by Asha')
      same(await bala.page.getByRole('button', { name: 'Actions for this post' }).count(), 0, 'edit menus:')
    })
    await check('Bala can’t answer the friend request Chitra sent to Asha', async () => {
      const [request] = (await asha.api('GET', '/friends')).json<FriendsOverview>().incoming
      same((await bala.api('POST', `/friends/requests/${request.id}/accept`)).status, 404, 'answer to accepting it')
      same((await bala.api('DELETE', `/friends/requests/${request.id}`)).status, 404, 'answer to deleting it')
      same((await asha.api('GET', '/friends')).json<FriendsOverview>().incoming.length, 1, 'requests still waiting:')
    })
  },
}
