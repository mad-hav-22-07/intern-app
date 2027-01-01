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

Two refusals come before anything was read or saved, so the site sends the same request again by itself, a save too
(`src/lib/api.ts`):

- **503 `database_waking`**: the live database was asleep and is starting, which takes 15 to 30 seconds. Any route that needs
  a login can answer it. The site asks again every 2 to 4 seconds, for a minute.
- **429 without our `error`**: AWS had no free copy of the API, so our code never ran. The site tries 3 more times, after
  0.5 to 3 seconds, then up to 6, then up to 9. A 429 with an `error` is a limit of ours, and the site never repeats it.

The waits are random, so that students who were refused together don't come back together. Leaving the page or signing out
ends them, but a save goes on, unless it came from a dialog or a comment box that is gone. Nothing else is ever repeated:
after another failure, or once a reply from Claude has begun, the server may have saved something. A request that has
already reached the database waits up to 35 seconds for it, and then fails with a 500.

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
| `GET /friends/challenges` | My latest 100 challenges | → `challenge[]` |
| `GET /friends/challenges/updates` | The server's clock and the challenges that can still change, for the site's timer | → `challengeUpdates` |
| `POST /friends/challenges` | Challenge a friend, to start 0, 5, 10 or 30 minutes after they accept | `challengeInput` → `challenge` |
| `POST /friends/challenges/:id/accept` | Accept a challenge sent to me, which sets its start time | → `challenge` |
| `POST /friends/challenges/:id/decline` | Decline it | → `challenge` |
| `POST /friends/challenges/:id/result` | A coding round's score from a page of the release before. Goes in the next release | `challengeResult` → `challenge` |

- A friend has 24 hours to accept. Until then `startsAt` is null and `closesAt` is when those hours are up. The
  server sets `startsAt` from its own clock at the moment of accepting, and accepting again doesn't move it.
- Challenges sent before 0003 have a fixed `startsAt`, even unanswered ones, and `startsInMins` is null. They can
  be accepted until 24 hours after it.
- Two answers at once: the first one counts, and the other gets 409.
- Sending the same challenge (friend, paper and minutes) again returns the first one while it is unanswered. For two
  minutes it also does after the friend has accepted, because the reply to the first may have been lost.
- At most 5 challenges I sent to one friend can be open. One we have both finished no longer counts. One that was
  declined counts for an hour after it was sent, because each one pops up on the friend's screen.
- Without `startsInMins` the answer is 400 and asks the student to reload: their page is from before 0003.
- `updates` leaves out what started, or was sent if unanswered, over two days ago. Nothing changes after 27 hours,
  so those are only history. Ask for it on a timer, and for the full list only on the page that shows it: with 100
  old challenges the list is 44 KB each time and `updates` about 2 KB. Asking every 10 seconds is 6 of the 240
  requests a minute.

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

## `/feedback` (contract: `feedback.ts`)

| Route | Does | In → out |
| --- | --- | --- |
| `GET /feedback` | Whether there is a Claude key, and how many checks are left today | → `feedbackStatus` |
| `POST /feedback` | Check an answer to a written case, or to a guesstimate or case of the day | `feedbackInput` → `feedbackReply` |

`POST` takes several seconds, and 36 at most. The answer can have 6,000 characters. `parts` has the five of
that kind of case, in the order to show them. A short case without a sum in the answer has four. `problems` is worst first, and can be empty. A `quote` is what the
student typed, or null when the problem is something that isn't there. Every `sum`, and whether a sum in the
answer is wrong, is worked out by our code.

A student gets 10 checks a day, and one that fails isn't counted. Each error's `message` says what to do:

| Status and code | What happened | Would the same answer work later? |
| --- | --- | --- |
| 503 `feedback_off` | There is no Claude key | No |
| 503 `feedback_broken`, `feedback_spent` | The key or the request is refused, or the credits are used up | Not until we fix it |
| 503 `feedback_busy`, `feedback_unreachable` | Claude has too much to do, or couldn't be reached | Yes, in a minute |
| 503 `feedback_slow`, `feedback_halfway` | It took over 36 seconds, or came back incomplete | Yes, at once |
| 503 `feedback_long`, `feedback_declined` | The feedback was cut off, or Claude refused | Only if the student changes the answer |
| 429 `daily_limit` | All 10 are used | After midnight |
| 429 `too_many_failed` | 10 failed today after Claude had worked on them, which costs us | After midnight |

The API keeps neither the answer nor the feedback, only the count.

## `/marking` (contract: `marking.ts`)

**Off for now.** Without `GEMINI_API_KEY` in the server's settings, `on` is false, the page shows no box for it and
`POST` answers 503 `marking_off`.

| Route | Does | In → out |
| --- | --- | --- |
| `GET /marking` | Whether there is a Gemini key, which cases can be marked, and how many marks are left today | → `markingStatus` |
| `POST /marking` | Points out of 100, a label and feedback for a written guesstimate | `markingInput` → `markingReply` |

A student gets 10 marks a day, and one that fails isn't counted. The count is only in the server's memory, so it
starts again with the server and each copy of the function counts on its own. Move it to `ai_usage` before there is a key.

## `/interviews` (contract: `interviews.ts`)

**Closed for now.** While `INTERVIEWS_OPEN` in `shared/interviewsOpen.ts` is false, every route here answers 403
`interview_closed` to anyone signed in, before it reads or counts anything. So nobody can spend Claude credits through
them. The rest of this section is about when they are open.

| Route | Does | In → out |
| --- | --- | --- |
| `GET /interviews` | Whether there is a Claude key, and how many interviews are left today | → `interviewStatus` |
| `POST /interviews` | Open a round. Gives the first question without asking Claude | `interviewStart` → `startedInterview` |
| `POST /interviews/:id/turns` | Send an answer, and get the interviewer's next line as it is written | `interviewSoFar` → lines of `InterviewEvent` |
| `POST /interviews/:id/hint` | A nudge on the line that waits for an answer | `hintInput` → `hintReply` |
| `POST /interviews/:id/review` | What was wrong, why and how to fix it, for each question answered | `interviewSoFar` → `interviewReview` |

The browser sends the whole conversation each time, because the API keeps none of it. The API keeps our round and
question ids, and which question each line of the interviewer belonged to. From that it decides whose turn it is, allows
at most two follow-ups a question, and ends the round. The text of our questions and `goodAnswer` always come from us.

- **Sending again.** The last turn can be sent again as it was, if its reply got lost. A turn counts only once its
  `done` is on the way, so after a `failed`, or no last line at all, drop the text and send the same answer again.
  A hint can be asked for on the line before as well, for the same reason.
- **One at a time.** While Claude works on an interview, any other request for it gets 409 `interview_in_progress`.
- **Two a day.** One is used up when Claude first works on the interview. Rounds opened and left are free, and are
  deleted when the student opens the same round again. A hint on a question itself is written by us, and is free too.
- **The ceiling.** 36 turns and hints in one interview, failed ones that may have cost us included, and 4 reviews.
  All that was said can be 60,000 bytes. In English even the longest answers fit, but in other scripts a letter takes up
  to 3 bytes. An answer that goes over it is refused before it costs anything, and a shorter one or the review still works.
- **After the review** was asked for, the round takes no more answers, because the review has the right ones in it.

`INTERVIEW_ERRORS` in the contract says what the page can offer for each code, and `message` says it to the student:

| Status and code | What happened |
| --- | --- |
| 403 `interview_closed` | Mock interviews are closed. Only a tab opened before that still asks |
| 503 `interview_off`, `interview_broken`, `interview_spent` | There is no key, it or the request is refused, or the credits are used up |
| 503 `interview_busy`, `interview_unreachable` | Claude has too much to do, or couldn't be reached |
| 503 `interview_slow`, `interview_halfway`, `interview_long` | It took over 36 seconds, broke off, or got too long |
| 503 `interview_declined` | Claude refused to reply to what was written |
| 409 `interview_in_progress` | The last request is still being worked on |
| 409 `interview_over` | The round is finished, or its review was asked for |
| 409 `interview_out_of_step` | The number of answers doesn't fit ours, as when it went on in another tab |
| 429 `daily_limit`, `interview_full`, `interview_reviews_used` | One of the limits above |
| 413 `interview_full` | This answer makes the conversation too long |
| 404 `not_found` | We don't have this interview, or it is another student's |

During a turn, the 503 codes can also come as the `failed` line of a reply that began with 200.
`q-mental` gets 400: it is three sums, and has no interviewer.

## `/admin` (contract: `admin.ts`)

| Route | Does | In → out |
| --- | --- | --- |
| `GET /admin/people` | Admin: how many students and how much they do. Counts only | → `peopleStats` |
| `GET /admin/server?range=` | Admin: requests, delay and errors | `serverQuery` → `serverStats` |

Every request writes one log line with its route pattern, status and time: `api/src/traffic.ts`. It never
holds the address, the body or who asked. On a laptop the Server tab adds those up in memory. On Lambda it
reads CloudWatch, and the API's role needs `cloudwatch:GetMetricData`, plus `logs:StartQuery` and
`logs:GetQueryResults` on its own log group. It asks the database only whether you are an admin, at most once every
ten minutes. So it can be read while the database is down. But an open Server tab asks for challenges like every other
page, so it keeps the database awake until 30 minutes after you last used it, at about $0.09 an hour.

- The line says in `wakeMs` how long the request waited for the database to wake. Those requests are in `waking.waited`.
- It has `waking` if the answer was 503 `database_waking`. `waking.askedAgain` counts those. The site asks again, so they
  aren't in `errors`.
  `delay` and `database` leave them out, and so they do with requests that take as long as Claude writes: `POST
  /assistant`, `POST /feedback`, and the turns, hints and reviews of `/interviews`. A new route that waits for
  Claude goes into `CLAUDE_ROUTES` in the contract. The log query has room for one more, because a `case` in
  CloudWatch has ten branches.
- `errors` counts answers with a 5xx status. When Claude can't be asked, or a check, hint or review fails, that is a
  503. A streamed reply has begun with 200, so one that then ends in `failed` is only an error in the log. A student
  who closes the page is neither.
- It has `wakeFailed` if the request gave up on the wake. `waking.gaveUp` counts those, and a route's `errors` leaves
  them out. `waking.stillAsleep` says that nothing has reached the database since.
- `databaseFullMinutes` counts the minutes with the database busy at its limit, once there are 5 within any 10. It leaves
  out the 10 minutes after each wake, because Aurora then goes to its limit by itself.
- The page marks a number only when something should be done, and says what. It judges the slowest 5% from 20 requests
  up. With 5 to 19 it marks only a typical time over 2 seconds.
