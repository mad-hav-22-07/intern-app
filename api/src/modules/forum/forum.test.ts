import { randomUUID } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { ROLE_IDS } from '@shared/contracts/common'
import { postQuery, type ForumComment, type ForumPost, type ReportedPost, type Thread } from '@shared/contracts/forum'
import { createTestApp } from '../../../test/helpers'
import { forumComments, forumPosts, forumReports, forumVotes, users } from '../../db/schema'
import { listPosts } from './service'

let t: Awaited<ReturnType<typeof createTestApp>>
let asha: ReturnType<typeof t.as>
let ravi: ReturnType<typeof t.as>
let admin: ReturnType<typeof t.as>

beforeAll(async () => {
  t = await createTestApp()
  asha = t.as('ch23b017')
  ravi = t.as('cs23b001')
  admin = t.as('ee22b050')
  for (const student of [asha, ravi, admin]) await student('GET', '/api/forum/stats')
  await t.db.update(users).set({ name: 'Asha Quillfeather' }).where(eq(users.rollNo, 'CH23B017'))
  await t.db.update(users).set({ isAdmin: true }).where(eq(users.rollNo, 'EE22B050'))
})
afterAll(() => t.close())
beforeEach(async () => {
  await t.db.delete(forumPosts)
})

const draft = {
  title: 'Optiver round two',
  body: 'Mental maths, then a market making game.',
  topic: 'quant',
  flair: 'Question',
  isAnonymous: false,
}

async function newPost(by = asha, change: object = {}): Promise<ForumPost> {
  const res = await by('POST', '/api/forum/posts', { ...draft, ...change })
  expect(res.status).toBe(200)
  return res.body
}

async function newComment(by: typeof asha, postId: string, change: object = {}): Promise<ForumComment> {
  const input = { parentId: null, body: 'Same set for me.', isAnonymous: false, ...change }
  const res = await by('POST', `/api/forum/posts/${postId}/comments`, input)
  expect(res.status).toBe(200)
  return res.body
}

const thread = async (postId: string, by = ravi): Promise<Thread> =>
  (await by('GET', `/api/forum/posts/${postId}`)).body

const list = async (query = '', by = ravi): Promise<ForumPost[]> =>
  (await by('GET', `/api/forum/posts?${query}`)).body

test('an empty forum answers with nothing, not an error', async () => {
  expect(await list()).toEqual([])
  expect((await ravi('GET', '/api/forum/topics')).body).toEqual({})
  expect((await ravi('GET', '/api/forum/stats')).body).toEqual({ posts: 0, comments: 0, karma: 0 })
  expect((await admin('GET', '/api/forum/reports')).body).toEqual([])
})

test('a post shows its author to other students', async () => {
  const mine = await newPost()
  expect(mine).toMatchObject({ isMine: true, score: 0, commentCount: 0, editedAt: null })

  const [seen] = await list()
  expect(seen).toMatchObject({
    id: mine.id,
    isMine: false,
    author: { name: 'Asha Quillfeather', rollNo: 'CH23B017' },
  })
  expect(JSON.stringify(seen)).not.toContain('smail')
})

test('nothing anyone else receives can identify an anonymous author', async () => {
  const [author] = await t.db.select().from(users).where(eq(users.rollNo, 'CH23B017'))
  const post = await newPost(asha, { isAnonymous: true })
  const comment = await newComment(asha, post.id, { isAnonymous: true, body: 'More detail here.' })
  const removed = await newComment(asha, post.id, { isAnonymous: true, body: 'Second thoughts.' })
  await newComment(ravi, post.id, { parentId: removed.id })
  await asha('DELETE', `/api/forum/comments/${removed.id}`)

  expect(post).toMatchObject({ isMine: true, author: null })
  expect(comment).toMatchObject({ isMine: true, author: null })

  const onPost = { kind: 'post', id: post.id }
  const onComment = { kind: 'comment', id: comment.id }
  const requests: [string, string, object?][] = [
    ['GET', '/api/forum/posts'],
    ['GET', '/api/forum/posts?sort=new'],
    ['GET', '/api/forum/posts?sort=top'],
    ['GET', '/api/forum/posts?q=optiver'],
    ['GET', '/api/forum/posts?q=quillfeather'],
    ['GET', '/api/forum/posts?q=CH23B017'],
    ['GET', '/api/forum/topics'],
    ['GET', '/api/forum/stats'],
    ['GET', `/api/forum/posts/${post.id}`],
    ['PUT', '/api/forum/votes', { target: onPost, value: 1 }],
    ['PUT', '/api/forum/votes', { target: onComment, value: -1 }],
    ['POST', '/api/forum/reports', { target: onPost }],
    ['POST', '/api/forum/reports', { target: onComment, reason: 'Made up' }],
    ['GET', '/api/forum/reports'],
    ['POST', `/api/forum/posts/${post.id}/comments`, { parentId: comment.id, body: 'Thanks', isAnonymous: false }],
    ['PATCH', `/api/forum/posts/${post.id}`, { title: 'Taken over', body: 'x', topic: 'sde', flair: 'Question' }],
    ['PATCH', `/api/forum/comments/${comment.id}`, { body: 'Taken over' }],
    ['PUT', `/api/forum/posts/${post.id}/accepted`, { commentId: comment.id }],
    ['POST', `/api/forum/reports/${post.id}/dismiss`],
    ['DELETE', `/api/forum/comments/${comment.id}`],
    ['DELETE', `/api/forum/posts/${post.id}`],
  ]
  const secrets = [author.name, 'Quillfeather', author.rollNo, author.email, author.id].map((s) => s.toLowerCase())

  for (const roll of ['cs23b001', 'ee22b050']) {
    for (const [method, url, payload] of requests) {
      const res = await t.app.inject({
        method: method as 'GET',
        url,
        payload,
        headers: { authorization: `Bearer dev.${roll}` },
      })
      const raw = (res.body + JSON.stringify(res.headers)).toLowerCase()
      for (const secret of secrets) expect(raw, `${roll} ${method} ${url}`).not.toContain(secret)
      if (url.includes('q=quillfeather') || url.includes('q=CH23B017')) expect(res.json()).toEqual([])
    }
  }
})

test('filters, sorts and searches', async () => {
  const day = 86_400_000
  const old = await newPost(asha, { title: 'Goldman 100% aptitude', topic: 'finance', body: 'b'.repeat(900) })
  const fresh = await newPost(asha, { title: 'Rubrik phone screen', topic: 'sde' })
  await t.db
    .update(forumPosts)
    .set({ createdAt: new Date(Date.now() - 3 * day), score: 9 })
    .where(eq(forumPosts.id, old.id))
  const ids = async (query: string) => (await list(query)).map((p) => p.id)

  expect(await ids('sort=new')).toEqual([fresh.id, old.id])
  expect(await ids('sort=top')).toEqual([old.id, fresh.id])
  expect(await ids('range=today')).toEqual([fresh.id])
  expect(await ids('topic=finance')).toEqual([old.id])
  expect(await ids('limit=1&sort=new')).toEqual([fresh.id])
  expect((await list('topic=finance'))[0].body).toHaveLength(300)

  expect(await ids('q=screens')).toEqual([fresh.id])
  expect(await ids('q=rubr')).toEqual([fresh.id])
  expect(await ids('q=rubrik+scr')).toEqual([fresh.id])
  expect(await ids('q=0%25')).toEqual([old.id])
  expect(await ids('q=%25')).toEqual([old.id])
  expect(await ids(`q=${encodeURIComponent(`') or 1=1 --`)}`)).toEqual([])

  await t.db.update(forumPosts).set({ pinned: true }).where(eq(forumPosts.id, old.id))
  expect(await ids('sort=new')).toEqual([old.id, fresh.id])
  expect((await ravi('GET', '/api/forum/topics')).body).toEqual({ finance: 1, sde: 1 })
})

test('a full forum gives the same posts in the same order for every range, sort and topic', async () => {
  const [ashaRow] = await t.db.select().from(users).where(eq(users.rollNo, 'CH23B017'))
  const [raviRow] = await t.db.select().from(users).where(eq(users.rollNo, 'CS23B001'))
  const topics = [...ROLE_IDS, 'general'] as const
  // Pairs share a time and often a score, so that every tie-break is used. No age is near the edge of a range.
  await t.db.insert(forumPosts).values(
    Array.from({ length: 480 }, (_, i) => ({
      ...draft,
      title: `Round ${i}`,
      authorId: i % 3 ? ashaRow.id : raviRow.id,
      isAnonymous: i % 5 === 0,
      topic: topics[(i * 7) % 8],
      score: ((i * 37) % 23) - 4,
      pinned: i % 97 === 0,
      createdAt: new Date(Date.now() - ((i >> 1) * 2.3 + 0.7) * 3_600_000),
    })),
  )

  const ranks = { hot: sql`score / power(extract(epoch from now() - created_at) / 3600 + 2, 1.5) desc,`, top: sql`score desc,`, new: sql`` }
  const hours = { today: 24, week: 168, all: 1e6 }
  // `now()` stands still inside a transaction.
  await t.db.transaction(async (tx) => {
    for (const topic of ['all', ...topics])
      for (const range of ['today', 'week', 'all'] as const)
        for (const sort of ['hot', 'new', 'top'] as const) {
          const wanted = await tx
            .select({ id: forumPosts.id })
            .from(forumPosts)
            .where(sql`(${topic} = 'all' or topic = ${topic}) and created_at > now() - ${hours[range]} * interval '1 hour'`)
            .orderBy(sql`pinned desc, ${ranks[sort]} created_at desc, id`)
            .limit(50)
          const given = await listPosts(tx, raviRow.id, postQuery.parse({ topic, range, sort }))
          expect(given.map((post) => post.id), `${topic} ${range} ${sort}`).toEqual(wanted.map((post) => post.id))
        }
  })
})

test.each([
  ['GET', '/api/forum/posts?sort=random'],
  ['GET', '/api/forum/posts?limit=5000'],
  ['GET', '/api/forum/posts?q=%00'],
  ['GET', '/api/forum/posts/p1'],
  ['POST', '/api/forum/posts', { ...draft, title: '    a    ' }],
  ['POST', '/api/forum/posts', { ...draft, title: '\u200b'.repeat(5) }],
  ['POST', '/api/forum/posts', { ...draft, body: '\u2060' }],
  ['POST', '/api/forum/posts', { ...draft, body: 'x'.repeat(8001) }],
  ['POST', '/api/forum/posts', { ...draft, body: 'a\0b' }],
  ['POST', '/api/forum/posts', { ...draft, flair: 'Official' }],
  ['PUT', '/api/forum/votes', { target: { kind: 'post', id: randomUUID() }, value: 5 }],
] as [string, string, object?][])('%s %s refuses bad input', async (method, url, payload) => {
  const res = await ravi(method as 'GET', url, payload)
  expect(res.status).toBe(400)
  expect(res.body.error.message).toBeTruthy()
})

test('one student can’t bury everyone else’s posts', async () => {
  await newPost(asha)
  const replies = await Promise.all(Array.from({ length: 12 }, () => ravi('POST', '/api/forum/posts', draft)))
  expect(replies.map((r) => r.status).sort()).toEqual([...Array(10).fill(200), 429, 429])
  expect(await list('sort=new')).toHaveLength(11)
  await newPost(asha)
})

test('comments and reports have limits too', async () => {
  const posts = await Promise.all(Array.from({ length: 7 }, () => newPost()))
  const comments = []
  for (let i = 0; i < 30; i++) comments.push(await newComment(ravi, posts[i % 7].id))
  const input = { parentId: null, body: 'One more', isAnonymous: false }
  expect((await ravi('POST', `/api/forum/posts/${posts[0].id}/comments`, input)).status).toBe(429)
  expect((await thread(posts[0].id)).post.commentCount).toBe(5)

  const report = async (id: string) => (await ravi('POST', '/api/forum/reports', { target: { kind: 'comment', id } })).status
  for (const { id } of comments.slice(0, 20)) expect(await report(id)).toBe(204)
  expect(await report(comments[20].id)).toBe(429)
  expect(await report(comments[0].id)).toBe(204)
})

test('a long thread arrives complete and in order, and stops growing at 200 comments', async () => {
  const { id: postId } = await newPost()
  const [{ id: authorId }] = await t.db.select().from(users).where(eq(users.rollNo, 'CS23B001'))
  const bodies = Array.from({ length: 199 }, (_, i) => `Comment ${i}`)
  const at = Date.now() - 86_400_000
  await t.db
    .insert(forumComments)
    .values(bodies.map((body, i) => ({ postId, authorId, body, createdAt: new Date(at + i * 1000) })))
  await t.db.update(forumPosts).set({ commentCount: 199 })
  expect((await thread(postId)).comments.map((c) => c.body)).toEqual(bodies)

  await newComment(asha, postId)
  const input = { parentId: null, body: 'One too many', isAnonymous: false }
  expect((await asha('POST', `/api/forum/posts/${postId}/comments`, input)).status).toBe(409)
  expect((await thread(postId)).comments).toHaveLength(200)
})

test('writing cannot set the fields the server owns', async () => {
  const post = await newPost(ravi, { score: 99, pinned: true, authorId: randomUUID() })
  expect(post).toMatchObject({ score: 0, pinned: false, isMine: true })
})

test('only the author can edit, and edits are marked', async () => {
  const post = await newPost()
  const comment = await newComment(asha, post.id)
  const edit = { title: 'Optiver round three', body: 'Updated.', topic: 'quant', flair: 'Discussion' }

  for (const other of [ravi, admin]) {
    expect((await other('PATCH', `/api/forum/posts/${post.id}`, edit)).status).toBe(404)
    expect((await other('PATCH', `/api/forum/comments/${comment.id}`, { body: 'Nope' })).status).toBe(404)
  }
  expect((await thread(post.id)).post.title).toBe(draft.title)

  const res = await asha('PATCH', `/api/forum/posts/${post.id}`, edit)
  expect(res.body).toMatchObject({ ...edit, editedAt: expect.any(String) })
  await asha('PATCH', `/api/forum/comments/${comment.id}`, { body: 'Clearer now.' })
  expect((await thread(post.id)).comments[0]).toMatchObject({ body: 'Clearer now.', editedAt: expect.any(String) })
})

test('only the author or an admin can delete', async () => {
  const [mine, theirs] = [await newPost(), await newPost()]
  const comment = await newComment(asha, mine.id)

  expect((await ravi('DELETE', `/api/forum/posts/${mine.id}`)).status).toBe(404)
  expect((await ravi('DELETE', `/api/forum/comments/${comment.id}`)).status).toBe(404)
  expect((await thread(mine.id)).comments).toHaveLength(1)

  expect((await admin('DELETE', `/api/forum/comments/${comment.id}`)).status).toBe(204)
  expect((await asha('DELETE', `/api/forum/posts/${mine.id}`)).status).toBe(204)
  expect((await admin('DELETE', `/api/forum/posts/${theirs.id}`)).status).toBe(204)
  expect((await asha('DELETE', `/api/forum/posts/${mine.id}`)).status).toBe(404)
  expect(await list()).toEqual([])
})

test('a comment with replies loses its text but keeps the replies', async () => {
  const post = await newPost()
  const parent = await newComment(ravi, post.id, { body: 'Regret this.' })
  const reply = await newComment(asha, post.id, { parentId: parent.id })
  await asha('PUT', `/api/forum/posts/${post.id}/accepted`, { commentId: parent.id })

  expect((await ravi('DELETE', `/api/forum/comments/${parent.id}`)).status).toBe(204)
  const after = await thread(post.id)
  expect(after.comments).toContainEqual(
    expect.objectContaining({ id: parent.id, deleted: true, body: '', author: null, isMine: false }),
  )
  expect(after.comments).toContainEqual(expect.objectContaining({ id: reply.id, deleted: false }))
  expect(after.post).toMatchObject({ commentCount: 2, acceptedCommentId: null })

  const target = { kind: 'comment', id: parent.id }
  expect((await ravi('DELETE', `/api/forum/comments/${parent.id}`)).status).toBe(404)
  expect((await ravi('PATCH', `/api/forum/comments/${parent.id}`, { body: 'Back' })).status).toBe(404)
  expect((await asha('PUT', '/api/forum/votes', { target, value: 1 })).status).toBe(404)
  expect((await asha('POST', '/api/forum/reports', { target })).status).toBe(404)
  expect((await asha('PUT', `/api/forum/posts/${post.id}/accepted`, { commentId: parent.id })).status).toBe(403)
})

test('the comment count survives double submits', async () => {
  const post = await newPost()
  const [first] = await Promise.all([1, 2, 3].map(() => newComment(ravi, post.id)))
  expect((await thread(post.id)).post.commentCount).toBe(3)

  const codes = await Promise.all([1, 2].map(() => ravi('DELETE', `/api/forum/comments/${first.id}`)))
  expect(codes.map((r) => r.status).sort()).toEqual([204, 404])
  expect((await thread(post.id)).post.commentCount).toBe(2)
})

test('a reply must be under a comment on the same post', async () => {
  const [one, two] = [await newPost(), await newPost()]
  const elsewhere = await newComment(asha, one.id)
  const input = { parentId: elsewhere.id, body: 'Wrong thread', isAnonymous: false }

  expect((await ravi('POST', `/api/forum/posts/${two.id}/comments`, input)).status).toBe(404)
  expect((await ravi('POST', `/api/forum/posts/${randomUUID()}/comments`, { ...input, parentId: null })).status).toBe(404)
  expect(await thread(two.id)).toMatchObject({ post: { commentCount: 0 }, comments: [] })
})

test('votes count once per student, however often they are sent', async () => {
  const post = await newPost()
  const target = { kind: 'post', id: post.id }
  const vote = async (by: typeof ravi, value: number) =>
    (await by('PUT', '/api/forum/votes', { target, value })).body.score

  await Promise.all([1, 2, 3, 4].map(() => vote(ravi, 1)))
  expect(await vote(ravi, 1)).toBe(1)
  expect(await vote(asha, 1)).toBe(2)
  expect((await thread(post.id)).post).toMatchObject({ score: 2, myVote: 1 })

  expect(await vote(ravi, -1)).toBe(0)
  expect(await vote(ravi, 0)).toBe(1)
  expect(await vote(ravi, 0)).toBe(1)
  expect((await thread(post.id)).post.myVote).toBe(0)
  expect((await thread(post.id, asha)).post.myVote).toBe(1)
  expect(await t.db.select().from(forumVotes)).toHaveLength(1)

  const missing = { kind: 'post', id: randomUUID() }
  expect((await ravi('PUT', '/api/forum/votes', { target: missing, value: 1 })).status).toBe(404)
})

test('stats add up my own posts, comments and votes', async () => {
  const post = await newPost(asha, { isAnonymous: true })
  const comment = await newComment(asha, post.id)
  await newComment(ravi, post.id)
  await ravi('PUT', '/api/forum/votes', { target: { kind: 'post', id: post.id }, value: 1 })
  await ravi('PUT', '/api/forum/votes', { target: { kind: 'comment', id: comment.id }, value: -1 })
  await admin('PUT', '/api/forum/votes', { target: { kind: 'post', id: post.id }, value: 1 })
  expect((await asha('GET', '/api/forum/stats')).body).toEqual({ posts: 1, comments: 1, karma: 1 })
  expect((await ravi('GET', '/api/forum/stats')).body).toEqual({ posts: 0, comments: 1, karma: 0 })
})

test('only the post author accepts an answer, and only from that post', async () => {
  const [post, other] = [await newPost(), await newPost()]
  const answer = await newComment(ravi, post.id)
  const elsewhere = await newComment(ravi, other.id)
  const accept = async (by: typeof ravi, commentId: string | null) =>
    (await by('PUT', `/api/forum/posts/${post.id}/accepted`, { commentId })).status

  expect(await accept(ravi, answer.id)).toBe(403)
  expect(await accept(admin, answer.id)).toBe(403)
  expect(await accept(asha, elsewhere.id)).toBe(403)
  expect((await thread(post.id)).post.acceptedCommentId).toBeNull()

  expect(await accept(asha, answer.id)).toBe(204)
  expect((await thread(post.id)).post.acceptedCommentId).toBe(answer.id)
  expect(await accept(asha, null)).toBe(204)
  expect((await thread(post.id)).post.acceptedCommentId).toBeNull()
})

test('reports reach admins once per student and stay dismissed', async () => {
  const [post, quiet] = [await newPost(), await newPost()]
  const comment = await newComment(asha, quiet.id)
  const report = (by: typeof ravi, target: object, reason: string) =>
    by('POST', '/api/forum/reports', { target, reason })

  await Promise.all([1, 2].map(() => report(ravi, { kind: 'post', id: post.id }, 'Spam')))
  await report(admin, { kind: 'post', id: post.id }, 'Made up')
  await report(ravi, { kind: 'comment', id: comment.id }, 'Abusive')
  expect((await thread(post.id)).post.reportedByMe).toBe(true)
  expect((await thread(post.id, asha)).post.reportedByMe).toBe(false)

  const queue: ReportedPost[] = (await admin('GET', '/api/forum/reports')).body
  expect(queue).toHaveLength(2)
  expect(queue[0]).toMatchObject({ post: { id: post.id }, reportCount: 2, comments: [] })
  expect([...queue[0].reasons].sort()).toEqual(['Made up', 'Spam'])
  expect(queue[1]).toMatchObject({
    post: { id: quiet.id },
    reportCount: 0,
    comments: [{ comment: { id: comment.id }, reportCount: 1, reasons: ['Abusive'] }],
  })

  expect((await ravi('GET', '/api/forum/reports')).status).toBe(403)
  expect((await ravi('POST', `/api/forum/reports/${post.id}/dismiss`)).status).toBe(403)
  expect((await admin('POST', `/api/forum/reports/${post.id}/dismiss`)).status).toBe(204)
  expect((await admin('POST', `/api/forum/reports/${quiet.id}/dismiss`)).status).toBe(204)
  await report(ravi, { kind: 'post', id: post.id }, 'Spam')
  expect((await admin('GET', '/api/forum/reports')).body).toEqual([])
  expect(await t.db.select().from(forumReports)).toHaveLength(3)
})
