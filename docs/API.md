# API

Every path starts with `/api`. Request and response shapes are the Zod schemas in `shared/contracts/`,
named in the last column. Every route except `GET /api/health` and `POST /api/wake` needs `Authorization: Bearer <token>`,
or the same value as `x-login`, which the site uses because CloudFront, planned for the public launch, replaces `Authorization`.

On your laptop, `dev.me23b000` is a valid token for that roll number, and any other works the same way:

```bash
curl -H 'Authorization: Bearer dev.me23b000' http://127.0.0.1:8787/api/me
```

A request that works answers 200 with JSON, or 204 with nothing. Fields the schema doesn't name are
dropped from the answer.

Errors always look like `{ "error": { "code": "not_found", "message": "Post not found." } }`, and the
message is safe to show. Days are calendar days in India, decided by the server.

Each student gets 240 requests a minute, and 100 people searches an hour. After that the answer is 429.
Live, each running copy of the API counts for itself, so the real limit can be higher.

`POST /api/wake` is what the sign-in page calls once when it opens, to start the sleeping live database early. It takes
nothing, always answers 204, and asks the database at most once a minute from each copy, whoever calls.

## `/me` (contract: `me.ts`)

| Route | Does | In → out |
| --- | --- | --- |
| `GET /me` | Everything about the signed-in student | → `me` |
| `PATCH /me/profile` | Edit name, branch, year, CGPA or target roles | `profileUpdate` → `profile` |
| `PATCH /me/settings` | Set the daily goal | `settingsUpdate` → 204 |
| `PUT /me/items` | Tick or clear items | `itemsUpdate` → `todayCount` |
| `POST /me/activity` | Count one activity toward today, up to a daily limit | `activityLog` → `todayCount` |
| `POST /me/import` | Copy in progress saved in the browser before accounts | `browserImport` → `me` |

## `/exams` (contract: `exams.ts`)

The multiple-choice papers. Coding rounds aren't here: they are in `src/data/`, scored in the browser and
saved through `/attempts`.

| Route | Does | In → out |
| --- | --- | --- |
| `GET /exams` | Papers that have enough questions behind them | → `examPaper[]` |
| `POST /exams/:id/start` | Draw the questions, without their answers | `examStart` → `startedExam` |
| `POST /exams/:id/submit` | Mark the answers and explain each one | `examSubmission` → `examResult` |

Send back the `seed` and `version` that `start` gave. If the question files changed in between, `submit`
answers 409 and the paper has to be started again. With a `challengeId`, both students get the same
questions, and `submit` also saves the score to the challenge.

`submit` saves the marked paper too, for `/attempts`. Sending the same answers again gives the same reply and
saves nothing new. Different answers for a paper already handed in get 409.

## `/attempts` (contract: `attempts.ts`)

My finished papers and coding rounds. Nobody else can open them, not even the other student in a challenge.

| Route | Does | In → out |
| --- | --- | --- |
| `GET /attempts` | Mine, latest first, without questions or code. At most 200 | → `attemptSummary[]` |
| `GET /attempts/:id` | One of mine in full | → `attempt` |
| `POST /attempts` | Save a finished coding round, alone or in a challenge | `roundSubmission` → `savedRound` |

- The `:id` of an attempt made in a challenge is the challenge's id. For a paper taken alone it is the `seed`.
  The id of a challenge I haven't finished answers 404, like one that doesn't exist.
- The newest 200 are kept for each student. One more pushes out the oldest.
- `saved` is false for a challenge we have only the score of, usually from before attempts were saved. A
  multiple-choice one then comes with its questions and right answers but no `picked`, unless the paper has
  changed since. Then `questions` is empty. A coding round has no code.
- Work done alone can't use the id of one of my challenges, here or in `submit` above: 400. It would stand where
  the challenge's own result goes.
- Coding rounds are judged in the browser, so what `POST /attempts` gets is the student's own claim. In a
  challenge it sends the score too, once. It refuses a paper that the server marks.

## `/forum` (contract: `forum.ts`)

| Route | Does | In → out |
| --- | --- | --- |
| `GET /forum/posts` | List, filter and search. Bodies are cut to 300 characters | `postQuery` → `forumPost[]` |
| `GET /forum/topics` | Posts per topic | → `topicCounts` |
| `GET /forum/stats` | My posts, comments and karma | → `forumStats` |
| `POST /forum/posts` | New post | `postInput` → `forumPost` |
| `GET /forum/posts/:id` | A post with its comments | → `thread` |
| `PATCH /forum/posts/:id` | Edit my post | `postEdit` → `forumPost` |
| `DELETE /forum/posts/:id` | Delete my post, or any post as admin | → 204 |
| `PUT /forum/posts/:id/accepted` | Accept an answer on my post, or clear it with null | `acceptInput` → 204 |
| `POST /forum/posts/:id/comments` | Comment or reply | `commentInput` → `forumComment` |
| `PATCH /forum/comments/:id` | Edit my comment | `commentEdit` → `forumComment` |
| `DELETE /forum/comments/:id` | Delete my comment, or any as admin. One with replies only loses its text | → 204 |
| `PUT /forum/votes` | Vote, or clear with 0 | `voteInput` → `voteResult` |
| `POST /forum/reports` | Report a post or comment | `reportInput` → 204 |
| `GET /forum/reports` | Admin: posts with open reports, on them or their comments | → `reportedPost[]` |
| `POST /forum/reports/:id/dismiss` | Admin: keep the post. `:id` is the post's | → 204 |

## `/friends` (contract: `friends.ts`)

| Route | Does | In → out |
| --- | --- | --- |
| `GET /friends` | Friends and pending requests | → `friendsOverview` |
| `GET /friends/people?q=` | Find a student by name or roll number, 3 characters or more | `peopleQuery` → `personResult[]` |
| `POST /friends/requests` | Send a request, or accept theirs if they asked first | `friendRequestInput` → `friendRequest` |
| `POST /friends/requests/:id/accept` | Accept a request sent to me | → 204 |
| `DELETE /friends/requests/:id` | Ignore or cancel a request | → 204 |
| `GET /friends/:userId` | What a friend can see, or what my friends see of me | → `friendProfile` |
| `DELETE /friends/:userId` | Unfriend, and drop unanswered challenges between us | → 204 |
| `GET /friends/leaderboard?range=` | Me and my friends, ranked for the `week` or for `all` time | `leaderboardQuery` → `leaderboardRow[]` |
| `GET /friends/challenges` | My challenges | → `challenge[]` |
| `POST /friends/challenges` | Challenge a friend, starting within 14 days | `challengeInput` → `challenge` |
| `POST /friends/challenges/:id/accept` | Accept a challenge sent to me | → `challenge` |
| `POST /friends/challenges/:id/decline` | Decline it | → `challenge` |

Results count until 24 hours after the start, or up to 3 hours later for a round already under way. They come
in through `POST /exams/:id/submit` and, for a coding round, `POST /attempts`.

## `/competitions` (contract: `competitions.ts`)

| Route | Does | In → out |
| --- | --- | --- |
| `GET /competitions` | Listings that haven't closed, soonest first | → `competition[]` |
| `POST /competitions` | Admin: add | `competitionInput` → `competition` |
| `PATCH /competitions/:id` | Admin: edit | `competitionEdit` → `competition` |
| `DELETE /competitions/:id` | Admin: remove | → 204 |

## `/bluebook` (contract: `bluebook.ts`)

| Route | Does | In → out |
| --- | --- | --- |
| `GET /bluebook/companies` | Every entry | → `company[]` |

## `/assistant` (contract: `assistant.ts`)

| Route | Does | In → out |
| --- | --- | --- |
| `GET /assistant` | Whether there is a Claude key, and how many questions are left today | → `assistantStatus` |
| `POST /assistant` | Ask, and get the reply as it is written | `assistantInput` → lines of `AssistantEvent` |

The reply is `application/x-ndjson`: one JSON value on each line, each sent as soon as it exists.

```
{"type":"doing","text":"Reading the Optiver entries"}
{"type":"text","text":"In 2025-26, **Optiver** "}
{"type":"text","text":"ran a group discussion."}
{"type":"done","questionsLeftToday":11}
```

Join the `text` pieces. `doing` is what to show until the next one. The last line is always `done` or `failed`,
and `failed` has a `message` for the student, so a reply without either was cut off on the way. Its `canRetry` is
false when the same question would fail again. What stops a question before it begins is an ordinary error: 503
`assistant_off` without a key, 503 `assistant_broken` or `assistant_unreachable`, and 429 `daily_limit` after 12
questions in a day. A question that Claude never worked on isn't counted.

`history` is what was said before in this chat. The API stores no chats, and believes nothing in `history`.

## `/admin` (contract: `admin.ts`)

| Route | Does | In → out |
| --- | --- | --- |
| `GET /admin/people` | Admin: how many students and how much they do. Counts only | → `peopleStats` |
| `GET /admin/server?range=` | Admin: requests, delay and errors | `serverQuery` → `serverStats` |

Every request writes one log line with its route pattern, status and time: `api/src/traffic.ts`. It never
holds the address, the body or who asked. On a laptop the Server tab adds those up in memory. On Lambda it
reads CloudWatch, and the API's role needs `cloudwatch:GetMetricData`, plus `logs:StartQuery` and
`logs:GetQueryResults` on its own log group. It asks the database only whether you are an admin, at most once every
ten minutes. So it can be read while the database is down, but refreshing it now and then for hours keeps the database
awake, at about $0.09 an hour.

- The line says in `wakeMs` how long the request waited for the database to wake. Those requests are in `waking`.
  `delay` and `database` leave them out, and the assistant's too, which take as long as Claude writes. A new route that
  waits for Claude goes into `CLAUDE_ROUTES` in the contract.
- It has `wakeFailed` if the request gave up on the wake. `waking.gaveUp` counts those, and a route's `errors` leaves
  them out. `waking.stillAsleep` says that nothing has reached the database since.
- `databaseFullMinutes` counts the minutes with the database busy at its limit, once there are 5 within any 10. It leaves
  out the 10 minutes after each wake, because Aurora then goes to its limit by itself.
- The page marks a number only when something should be done, and says what. It judges the slowest 5% from 20 requests
  up. With 5 to 19 it marks only a typical time over 2 seconds.
