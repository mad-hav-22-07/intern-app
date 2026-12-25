---
name: secure-coding
description: Security checks for this project. Use while writing or changing an API route or a contract in shared/contracts, sign-in and accounts, any screen that shows text or links a student typed, or the assistant. Not for styling, static pages, or editing problem and question data.
---

# Secure coding

The likely attacker is another student with a valid login. They can read our public source and call
the API without our pages. These checks add to the security rules in `CLAUDE.md`.

## Before writing the route

Write abuse cases next to use cases. Answer these, and tell the person you work with in plain words:

1. Who owns the row, and which column says so?
2. What leaves the server?
3. What could another student learn from the reply, an error or a count?
4. What happens if the same request arrives twice?
5. What does it cost, or who does it bother, if it is sent 1,000 times?

Then ask "how would I misuse this?" and make that your first test.

## Who owns the row

- Put the owner in the `where` of the update or delete itself, with
  `.returning({ id: forumPosts.id })`. If no row comes back, `throw notFound('Post')`. Don't read,
  compare, then write.
- Rows shared by two students have sides. Only the addressee accepts a friend request, not its sender.
- Check ids in the body too: `parentId` and `commentId` must belong to the post in the URL, and
  `opponentId` must be a friend.
- Admin routes need `preHandler: requireAdmin`. Hiding the button protects nothing.
- A new table about a student uses `userId()` in `schema.ts`, so deleting the account deletes the rows.

## What leaves the server

- Give every route a `response` schema from `shared/contracts/`. It drops any field the contract
  doesn't list. Without one, returning a `users` row sends the email and CGPA.
- Send other students as `person`. `profile` is only for its owner.
- Data the page hides is still sent. A challenge's `theirs` stays `null` until both have finished.

## What an error or a count gives away

- Use the same 404 for "doesn't exist" and "isn't yours".
- `AppError` messages are shown to students, so never pass on a caught error's message: a database
  error contains the query and its values. Let it become the plain 500.
- Anonymous authors leak sideways. No post count, karma or search by author that others can see may
  include anonymous posts.
- Sign-up and password reset show the same message whether or not the address has an account. Keep the
  error codes `src/lib/auth.ts` hides. Sign-up may mention an existing account only after the right code,
  which proves whose address it is.
- People search needs three characters so nobody can list the batch, but `%%%` matches everyone.
  Escape `%`, `_` and `\` before `ilike`, and cap the rows.

## The same thing twice

A sleeping database is slow and the site gives up after 40 seconds, so students will press again.

- Let the unique index decide, not a check before the insert. Votes, reports, friendships, results and
  ticked items have one. Without `.onConflictDoNothing()` or `.onConflictDoUpdate()` a repeat is a 500.
- Count only rows that changed, so ticking an item twice moves the streak once. Change a row and its
  counter (`score`, `commentCount`) in one `db.transaction`.
- Posts and comments have no such index. Disable the button while sending, and after a timeout reload
  the list before offering to send again.

## Rate limits

- `api/src/app.ts` allows 240 requests a minute per student, counted in memory. Each Lambda copy
  counts separately, so this slows a script down but is not a cap.
- For rows a student adds, call `limitRows` from `api/src/limits.ts` in the same transaction. It counts in
  the database, so it holds across Lambda copies.
- Anything that costs money is counted in Postgres before the spend, in one statement, so parallel
  requests can't slip past. `claimUse` in `api/src/ai/usage.ts` does this:

```ts
const [used] = await db
  .insert(aiUsage)
  .values({ userId: request.user.id, day: indiaDay(), count: 1 })
  .onConflictDoUpdate({
    target: [aiUsage.userId, aiUsage.day],
    set: { count: sql`${aiUsage.count} + 1` },
    setWhere: lt(aiUsage.count, dailyLimit),
  })
  .returning()
// No row: the limit is reached, so refuse before calling Claude.
```

## Text, links and numbers from students

- Every string in a contract has a `max`. Checks in the form are a courtesy; the contract is the check.
- Show post and comment bodies with `RichText` in `src/components/forum/`.
- Plain `z.url()` accepts `javascript:` links. Require https, as `shared/contracts/competitions.ts` does.
- Search with `websearch_to_tsquery`. `to_tsquery` fails on text like `dp & (`. Keep input out of `sql.raw`.
- Coding round scores can be faked. Refuse impossible ones, and any for a paper the server marks.

## The assistant

The question, the chat history, the entries and the reply are all untrusted. A student can rewrite the
assistant's side of the history, and entries come from student feedback, so any of them can contain
"ignore your instructions".

- The system prompt is not a security boundary. What Claude can reach is decided in
  `api/src/modules/assistant/tools.ts`, and none of its tools takes an id or returns anything about a student,
  a mock paper's answers, a hidden test or a solution. `tools.test.ts` checks that.
- Check every tool input with its Zod schema, and cap the result, the rounds, the history and `max_tokens`.
- Don't send or log who is asking. The log never holds the question, the reply or what was looked up.
- Show the reply with `ReplyText`, which makes no links. Don't use `RichText`.
- Keep both routes behind login. The entries are not for outsiders.

## Feedback on cases

- The answer is data, and so is what Claude says about it. `check.ts` drops quotes that aren't in the answer, and
  `sums.ts` reads sums with its own parser. Never use `eval` or `Function`.
- Send only the case, our solution and the answer. The database and the log keep neither the answer nor the feedback.

## Sign-in

- A missing, expired or forged token always gets the same 401. Don't say which it was.
- `verifyDevToken` lets anyone in as anyone. It is for `localServices` and tests only.

## Test it as a second student

```ts
test('only the student who was asked can see or accept a friend request', async () => {
  const sender = t.as('me23b001')
  const receiver = t.as('me23b002')
  const stranger = t.as('me23b003')
  const receiverId = (await receiver('GET', '/api/me')).body.profile.id
  const sent = await sender('POST', '/api/friends/requests', { userId: receiverId })
  const accept = `/api/friends/requests/${sent.body.id}/accept`

  expect((await stranger('GET', '/api/friends')).body.incoming).toEqual([])
  expect((await stranger('POST', accept)).status).toBe(404)
  expect((await sender('POST', accept)).status).toBe(404)
  // Still pending, so neither attempt changed the row.
  expect((await receiver('GET', '/api/friends')).body.incoming).toHaveLength(1)
})
```

`t` comes from `createTestApp()` in `api/test/helpers.ts`; `api/test/auth.test.ts` shows the setup.

## Stop and ask Madhav first

Changing `api/src/auth.ts`, a route without login, storing a new kind of personal data, a file upload, a
new outside service or AWS permission, the API fetching a URL a student typed, or loosening a limit.

Adapted from https://github.com/addyosmani/agent-skills at 702dac3, MIT.
