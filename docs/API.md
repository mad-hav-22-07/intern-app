# API

Every path starts with `/api`. Request and response shapes are the Zod schemas in `shared/contracts/`,
named in the last column. Every route except `/health` needs `Authorization: Bearer <token>`.

On your laptop, `dev.me23b042` is a valid token for that roll number, and any other works the same way:

```bash
curl -H 'Authorization: Bearer dev.me23b042' http://127.0.0.1:8787/api/me
```

Errors always look like `{ "error": { "code": "not_found", "message": "Post not found." } }`, and the
message is safe to show. Days are calendar days in India, decided by the server.

## `/me` (contract: `me.ts`)

| Route | Does | In → out |
| --- | --- | --- |
| `GET /me` | Everything about the signed-in student | → `me` |
| `PATCH /me/profile` | Edit profile | `profileUpdate` → `profile` |
| `PATCH /me/settings` | Set the daily goal | `settingsUpdate` → 204 |
| `PUT /me/items` | Tick or clear items | `itemsUpdate` → `todayCount` |
| `POST /me/activity` | Count one activity toward today | `activityLog` → `todayCount` |
| `POST /me/import` | Copy old browser progress in, once | `browserImport` → `me` |

## `/forum` (contract: `forum.ts`)

| Route | Does | In → out |
| --- | --- | --- |
| `GET /forum/posts` | List, filter and search | `postQuery` → `forumPost[]` |
| `GET /forum/topics` | Posts per topic | → `Record<topicId, number>` |
| `GET /forum/stats` | My posts, comments and karma | → `forumStats` |
| `POST /forum/posts` | New post | `postInput` → `forumPost` |
| `GET /forum/posts/:id` | A post with its comments | → `thread` |
| `PATCH /forum/posts/:id` | Edit my post | `postEdit` → `forumPost` |
| `DELETE /forum/posts/:id` | Delete my post, or any post as admin | → 204 |
| `PUT /forum/posts/:id/accepted` | Accept an answer on my post | `acceptInput` → 204 |
| `POST /forum/posts/:id/comments` | Comment or reply | `commentInput` → `forumComment` |
| `PATCH /forum/comments/:id` | Edit my comment | `commentEdit` → `forumComment` |
| `DELETE /forum/comments/:id` | Delete my comment, or any as admin | → 204 |
| `PUT /forum/votes` | Vote, or clear with 0 | `voteInput` → `{ score }` |
| `POST /forum/reports` | Report a post or comment | `reportInput` → 204 |
| `GET /forum/reports` | Admin: reported posts | → `reportedPost[]` |
| `POST /forum/reports/:postId/dismiss` | Admin: keep the post | → 204 |

## `/friends` (contract: `friends.ts`)

| Route | Does | In → out |
| --- | --- | --- |
| `GET /friends` | Friends and pending requests | → `friendsOverview` |
| `GET /friends/people?q=` | Find a student by name or roll number | `peopleQuery` → `personResult[]` |
| `POST /friends/requests` | Send a request | `{ userId }` → `friendRequest` |
| `POST /friends/requests/:id/accept` | Accept a request sent to me | → 204 |
| `DELETE /friends/requests/:id` | Ignore or cancel a request | → 204 |
| `DELETE /friends/:userId` | Unfriend | → 204 |
| `GET /friends/leaderboard` | Me and my friends, ranked | `leaderboardQuery` → `leaderboardRow[]` |
| `GET /friends/challenges` | My challenges | → `challenge[]` |
| `POST /friends/challenges` | Challenge a friend to a mock exam | `challengeInput` → `challenge` |
| `POST /friends/challenges/:id/accept` | Accept, or `/decline` | → `challenge` |
| `POST /friends/challenges/:id/result` | Submit my result, once | `challengeResult` → `challenge` |

## `/competitions` (contract: `competitions.ts`)

| Route | Does | In → out |
| --- | --- | --- |
| `GET /competitions` | Listings that haven't closed | → `competition[]` |
| `POST /competitions` | Admin: add | `competitionInput` → `competition` |
| `PATCH /competitions/:id` | Admin: edit | partial `competitionInput` → `competition` |
| `DELETE /competitions/:id` | Admin: remove | → 204 |

## `/bluebook` (contract: `bluebook.ts`)

| Route | Does | In → out |
| --- | --- | --- |
| `GET /bluebook/companies` | Every entry | → `company[]` |
| `POST /bluebook/ask` | Ask a question | `askInput` → `askAnswer` |

## `/admin` (contract: `admin.ts`)

| Route | Does | In → out |
| --- | --- | --- |
| `GET /admin/people` | Admin: how many students and how much they do. Counts only | → `peopleStats` |
| `GET /admin/server?range=` | Admin: requests, delay and errors | `serverQuery` → `serverStats` |

Every request writes one log line with its route pattern, status and time: `api/src/traffic.ts`. It never
holds the address, the body or who asked. On a laptop the Server tab adds those up in memory. On Lambda it
reads CloudWatch, and the API's role needs `cloudwatch:GetMetricData`, plus `logs:StartQuery` and
`logs:GetQueryResults` on its own log group. It asks the database only whether you are an admin, once every
ten minutes, so looking at it doesn't keep the database awake.
