---
name: drizzle-postgres
description: Use when writing or reviewing database code in api/ - Drizzle queries and transactions in api/src/modules, tables in api/src/db/schema.ts, or migrations in api/drizzle. Not for Zod contracts, React code or the SQL practice problems.
---

# Drizzle and Postgres

The project has `drizzle-orm` 0.45, so write 0.x syntax only. Each module is handed a `db` (type `Db` in
`api/src/db/client.ts`). On a laptop and in tests it is PGlite. Live, it is Aurora, and every statement
is an HTTPS call through the RDS Data API.

Read [references/queries.md](references/queries.md) before writing a list query, a counter, an upsert or a
transaction. Its examples use this project's tables.

## Works locally, fails live

Tests run on PGlite, so they pass on all of these:

- **Ids and dates inside `sql`.** They reach Aurora as plain text, without their type. Use `eq`, `gte` or
  `inArray`, which send the column's type. Inside a template, nest them
  (`` sql<boolean>`${eq(forumPosts.authorId, userId)}` ``) or cast (`${value}::jsonb`).
- **Reading a `tsvector`.** The Data API can't return one, and `forumPosts` and `bluebookEntries` have a
  `search` column. On those two, always name the columns in `.select({ ... })` and `.returning({ ... })`.
- **`db.insert(...).select(...)`.** The installed Data API driver throws. Read the rows, then insert them
  with `.values()`.
- **Two queries at once in a transaction.** Refused. `await` them one by one, with no `Promise.all`.
- **Results over 1 MiB.** Refused. Give every list a `.limit()` and leave out columns the page doesn't
  show. 200 full forum posts would go over, so `listPosts` sends only the start of each body.
- **Rows over 64 KB.** Refused. Read a long `jsonb` list one item per row, like `readItems` in the attempts module.
- **Statements over 65,536 characters.** Insert at most 500 rows at a time.
- **Array values.** Not accepted. Store lists as `jsonb`, like `targetRoles`.
- **Session state.** It is wiped between calls: no `SET`, temporary tables, `LISTEN`/`NOTIFY`, or advisory
  locks held across calls. `.prepare()` gains nothing.

## Keep round trips few

- Never query inside a loop over rows (N+1). Use a join, or one `inArray` query grouped in JavaScript.
- Run independent reads together with `Promise.all`, outside a transaction.
- Put the ownership check in the `where` and read `.returning({ id: t.id })`, instead of selecting first.
  An empty result means missing or not theirs, so throw `notFound`.
- Use joins for related rows. The schema declares no `relations()`, so `db.query` with `with` compiles and
  then crashes.
- For a count per row, use `db.$count(...)` inside the select. Don't write that subquery in `sql`: without
  a join, Drizzle drops the table names and the condition compares a column with itself.

## Writes

- A write may run twice: students double-click, and the AWS client retries. Let a primary key or unique
  index decide, with `onConflictDoNothing` or `onConflictDoUpdate`.
- Add to a number in the database (`` sql`${t.count} + 1` ``). Never read it, add in JavaScript and write
  it back.
- Use `db.transaction` when two writes must agree. One statement is already all or nothing, and a
  transaction costs two extra calls.
- Inside it, use `tx` for every statement; a query on `db` escapes it. Helpers typed `Db` accept `tx`.
- To roll back, throw `notFound` or `conflict` from `api/src/errors.ts`. `tx.rollback()` reaches the
  student as a 500.
- Don't call Claude or any other service inside a transaction. It holds locks, and AWS rolls back after
  three idle minutes.
- `and()` skips `undefined`, which suits optional filters. In an update or delete, a `where` that ends up
  empty changes every row.
- `updatedAt` doesn't update itself. Set it in every update to `users` and `competitions`.
- `sql<number>` only labels the type. To convert, add `.mapWith(Number)`. `sum()` returns a string.

## Tables

`schema.ts` is Madhav's. Yadhu and Joel ask him before changing it.

- Reuse its `time()`, `createdAt()` and `userId()` helpers.
- For a fixed set of values, use `text` with `$type` and a `check`, like `friendships.status`. It is easier
  to change than a Postgres enum.
- Store days as `date(..., { mode: 'string' })`, filled from `indiaDay()` in `api/src/day.ts`.
- Make whatever must not repeat the primary key or a unique index.
- Postgres doesn't index foreign keys by itself. Index what you filter, join or sort by, with the filtered
  column first, like `forum_posts_topic_idx`.
- Use `onDelete: 'cascade'` if the row means nothing without its parent, `'set null'` if it should stay.

## Migrations

1. Edit `schema.ts`, then run `npm run db:generate -- --name=add-venue`.
2. Read the SQL. Stop if it has a `DROP` you didn't intend. Commit the file and `api/drizzle/meta`.
3. A new required column needs a `.default(...)`, or it fails on a table that has rows.

- **Renames.** The command asks whether the column is new or renamed, and needs a real terminal. Ask the
  person to run it and pick rename. The SQL must say `RENAME`; drop and add loses the data.
- **Hand-written SQL.** Run `npm run db:generate -- --custom --name=fix-topics` and fill in the file. Put
  `--> statement-breakpoint` between statements.
- **Already on `beta`.** Never edit it. Add a new migration.
- **`beta` gained one while you worked.** Take `beta`'s `api/drizzle`, remove your own files, and generate
  yours again.
- The dev server and tests apply migrations when they start. If you regenerate one your laptop already
  applied, it fails with "already exists". Say so and ask before deleting anything. If the person agrees,
  stop the server, delete `.data/postgres` (local test data only) and start again.
- The API never migrates Aurora. That is part of deployment, which Madhav owns.

Adapted from https://github.com/ccheney/robust-skills at d8b6602, MIT.
