# Query examples

`userId` is always `request.user.id`. Operators come from `drizzle-orm`, tables from `api/src/db/schema.ts`.

## A list in one query

```ts
const rows = await db
  .select({
    id: forumPosts.id,
    title: forumPosts.title,
    author: { name: users.name, rollNo: users.rollNo },
    isMine: sql<boolean>`${eq(forumPosts.authorId, userId)}`,
    myVote: forumVotes.value,
    createdAt: forumPosts.createdAt,
  })
  .from(forumPosts)
  .leftJoin(users, and(eq(users.id, forumPosts.authorId), eq(forumPosts.isAnonymous, false)))
  .leftJoin(forumVotes, and(eq(forumVotes.postId, forumPosts.id), eq(forumVotes.userId, userId)))
  .where(
    and(
      query.topic === 'all' ? undefined : eq(forumPosts.topic, query.topic),
      query.q ? sql`${forumPosts.search} @@ websearch_to_tsquery('english', ${query.q})` : undefined,
    ),
  )
  .orderBy(desc(forumPosts.createdAt), desc(forumPosts.id))
  .limit(query.limit)
```

- The anonymous check is in the join, so `author` is `null` and the name never leaves the database.
- "My vote" is also in the join. In the `where`, it would hide every post I haven't voted on.
- `id` breaks ties, so the order is the same each time.
- `createdAt` is a `Date`. The contracts want `createdAt.toISOString()`.

## Totals for many people

```ts
const totals = await db
  .select({
    id: users.id,
    name: users.name,
    weekCount: sql`coalesce(sum(${activityDays.count}), 0)`.mapWith(Number),
  })
  .from(users)
  .leftJoin(activityDays, and(eq(activityDays.userId, users.id), gte(activityDays.day, firstDay)))
  .where(inArray(users.id, [userId, ...friendIds]))
  .groupBy(users.id)
```

`count()` and `db.$count(table, where)` already return numbers. Use `db.$count` only inside a select. On
its own, `await db.$count(...)` throws on the live driver.

## Filter on a `jsonb` list

```ts
const forRole = await db
  .select({ id: competitions.id, title: competitions.title })
  .from(competitions)
  .where(sql`${competitions.roles} @> ${JSON.stringify([role])}::jsonb`)
  .orderBy(asc(competitions.startsAt))
  .limit(100)
```

## Change my own row

```ts
const [post] = await db
  .update(forumPosts)
  .set({ ...edit, editedAt: new Date() })
  .where(and(eq(forumPosts.id, postId), eq(forumPosts.authorId, userId)))
  .returning({ id: forumPosts.id })
if (!post) throw notFound('Post')
```

## Count up, with a limit

The row is created on the first call of the day and added to after that. `setWhere` stops it at the limit,
even if two requests arrive together.

```ts
const [usage] = await db
  .insert(aiUsage)
  .values({ userId, day: indiaDay(), count: 1 })
  .onConflictDoUpdate({
    target: [aiUsage.userId, aiUsage.day],
    set: { count: sql`${aiUsage.count} + 1` },
    setWhere: lt(aiUsage.count, dailyLimit),
  })
  .returning({ count: aiUsage.count })
const allowed = usage !== undefined
```

A retried call still counts twice here. When that matters, count the rows that were really added, as below.

## Save many, count only the new ones

```ts
await db.transaction(async (tx) => {
  let added = 0
  for (let i = 0; i < ids.length; i += 500) {
    const rows = ids.slice(i, i + 500).map((itemId) => ({ userId, kind, itemId }))
    const inserted = await tx
      .insert(progressItems)
      .values(rows)
      .onConflictDoNothing()
      .returning({ itemId: progressItems.itemId })
    added += inserted.length
  }
  if (added === 0) return
  await tx
    .insert(activityDays)
    .values({ userId, day: indiaDay(), count: added })
    .onConflictDoUpdate({
      target: [activityDays.userId, activityDays.day],
      set: { count: sql`${activityDays.count} + excluded.count` },
    })
})
```

- `returning` gives only the rows that were new, so sending the same list twice adds nothing.
- `excluded` is the row that was refused.
- `.values([])` throws. Return early when a list can be empty.
- `friendships` is unique on an expression, which `target` can't name. Use a bare `.onConflictDoNothing()`
  and check what `returning` gives back.

## Two writes that must agree

```ts
const score = await db.transaction(async (tx) => {
  const [post] = await tx
    .select({ id: forumPosts.id })
    .from(forumPosts)
    .where(eq(forumPosts.id, postId))
    .for('update')
  if (!post) throw notFound('Post')

  await tx
    .insert(forumVotes)
    .values({ userId, postId, value })
    .onConflictDoUpdate({ target: [forumVotes.userId, forumVotes.postId], set: { value } })

  const total = sql`(select coalesce(sum(${forumVotes.value}), 0) from ${forumVotes} where ${eq(forumVotes.postId, postId)})`
  const [updated] = await tx
    .update(forumPosts)
    .set({ score: total })
    .where(eq(forumPosts.id, postId))
    .returning({ score: forumPosts.score })
  return updated.score
})
```

`.for('update')` makes a second voter wait, so neither vote is missed in the total. A vote of `0` deletes
the row instead of inserting it.
