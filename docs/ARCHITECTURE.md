# Architecture

How the code fits together, and where to change things. `docs/API.md` lists every route.

## The parts

| Part | Folder | On your laptop | Live |
| --- | --- | --- | --- |
| Site: React 19, Vite, Tailwind | `src/` | http://localhost:5173 | Lambda, packed with the API |
| API: Fastify | `api/src/` | http://127.0.0.1:8787 | Lambda |
| Database: Postgres, through Drizzle | `api/src/db/` | PGlite, in `.data/postgres` | Aurora, over its Data API |
| Sign-in | `src/lib/auth.ts`, `api/src/auth.ts` | Any roll number | Cognito |
| Contracts: Zod schemas both sides import | `shared/contracts/` | | |

`api/src/config.ts` picks between the two columns. `api/src/dev.ts` starts the laptop version and
`api/src/lambda.ts` the live one, where `api/src/site.ts` sends the site's files. `infra/` describes the live
version, and `infra/README.md` says how to put a new release on AWS. What is left to do there is in
`docs/team/MADHAV.md`.

## From a click to the database and back

A student ticks a question in the question bank.

1. `src/pages/QuestionBank.tsx` calls `toggle(id)` from `useTicks()`, which treats the same question in a tracker
   as one, and that calls `toggleDone(id)` from `useApp()`.
2. `src/context/AppContext.tsx` shows the tick at once and puts the save in a queue
   (`src/lib/account.ts`). Saves go one at a time, so quick clicks end where the last one left them.
3. `src/lib/api.ts` sends `PUT /api/me/items` with the login token as `x-login`. Vite passes `/api` to port 8787,
   and on the live site one Lambda function answers both the pages and `/api`.
4. `api/src/auth.ts` checks the token and sets `request.user`. Fastify checks the body against
   `itemsUpdate` in `shared/contracts/me.ts`, and refuses it with a 400 if it doesn't fit.
5. `api/src/modules/me/routes.ts` calls `updateItems` in `service.ts`, which writes to `progress_items`
   and `activity_days` in one transaction. Every query there filters by the user's id.
6. The new count for today goes back and the page shows it. The answer is checked against the contract
   too, and any field the contract doesn't name is dropped.
7. If the save failed, the tick is undone and a message says why.

Every feature has the same shape: a page, a contract, a `routes.ts` and a `service.ts`.
`api/src/modules/index.ts` lists the modules. To send an error a student may read, throw `notFound`,
`forbidden`, `conflict` or `badRequest` from `api/src/errors.ts`. Anything else becomes a plain 500.

## Sign-in

- **On a laptop** the login is the text `dev.me23b000`. Keep the `VITE_COGNITO_` settings empty there,
  because the API that `npm run dev` starts accepts nothing else. The form isn't in a live build, and the
  API refuses to start with these logins on Lambda.
- **Live**, `src/lib/cognito.ts` calls Cognito directly. The short-lived token stays in memory. The
  long-lived one is in `localStorage` under `ipd.login.v1`, and gets a new short one 5 minutes before the
  old one runs out.
- The API creates the `users` row on a student's first request. The roll number comes from the email
  address, so nobody can type someone else's.
- The checks in the forms are there to help. The ones that count are in Cognito and `api/src/auth.ts`.
- Sign-up and password reset say the same thing whether or not an account exists. Don't make them more
  helpful, or anyone could use them to find out who has one.
- `AuthPage` is the frame of the signed-out pages: the form, and beside it, or above it on a phone, one sentence that
  names the roles in `src/data/roles.ts`. `/login` and `/reset-password` share it and come with the main file, so nothing
  blinks between them.
- Reading the code in a mail app can make a phone drop the page. `sessionStorage` keeps the address a code was sent to,
  so sign-up and reset open at that step again (`signUpUnderWay` and `resetUnderWay` in `src/lib/auth.ts`). For sign-up it
  also has the random username and first password. It never has the code or a password the student chose.
- `is_admin` can only be set in the database. No route writes it.
- `RequireAuth` in `src/App.tsx` sends signed-out visitors to `/login`. `AppProvider` holds back every page
  until the account has loaded, so a page never has to handle "not loaded yet" for `useApp()`.

## Saved progress and streaks

Anything a student can finish is a row in `progress_items`: a kind and an id. The kinds are `resource`,
`problem`, `daily` and `competition`. Ids starting `cp-` or `sq-` are solved problems, and every other tick
is a resource (`doneKind` in `src/lib/browserProgress.ts`). Rows of kind `activity` only count the daily
limits below.

**Never change an id** in `src/data/`. Every student who ticked it would lose the tick.

`activity_days` holds one number per student per day. These add to it:

- Ticking or solving something. Undoing it the same day takes it back.
- Posting on the forum, finishing a mock exam or finishing a mock interview, up to 3 of each a day. Mock interviews are
  closed for now, but what students did there still counts.
- The "Log study" button on Profile, once a day.

"Mark all done" on a chapter adds nothing, because it records old work, and neither does adding a contest to the
calendar. The limits are in
`api/src/modules/me/service.ts`.

A day counts for the streak if its number is above zero. The daily goal never breaks a streak, and neither
does an empty today, since the day isn't over (`shared/streak.ts`). The server decides which day it is, in
Indian time (`api/src/day.ts`). Lambda's own clock is in UTC, where the day changes at 5:30 am here.

The browser keeps only the login, the chosen light or dark theme, the current role, whether the student has seen the tour, forum posts and
comments not yet sent, answers to practice problems and cases, the last feedback on each case, interviews with Claude
and the last ten reviews, the coding language they last used, answers to today's question, papers and rounds
with the fixed interview questions under way, finished papers the server hasn't confirmed, which challenge notices it has
shown, and whether the student turned the browser's own notifications on. If it still has progress from before accounts,
`ImportOffer.tsx` offers to copy it in.

## Features

**One role at a time.** `useRole()` in `src/context/useRole.ts` gives the role the sidebar shows, and it
is the only place a page gets it from. `?role=` in the address wins, then the student's last choice in this
browser, then their first role. A link to one of their own roles switches to it, and any other role is only a
visit. A student with no role yet gets `NoRole` in place of the page.

**The page frame.** `Shell` sets the left edge and the width. Inside it every page has the same rows in the same
order: `BackLink` if it is about one thing, `PageHeader` with the words of its sidebar link, `FilterBar`, then the
content. Lists are `RowGroup`, and `Table` where students compare columns. An address with nothing behind it, or
something that isn't theirs, shows `Missing`. All are in `src/components/ui/`, and `src/pages/QuestionBank.tsx` is
the example to copy.

**The tour and the site guide.** `src/components/tour/steps.ts` has the words of the tour and what each step
points at, and `src/pages/Guide.tsx` has a line for every page. When you change a page, check that both still
say something true about it. Without a Claude key both leave out what needs it (`useHasClaude`). The tour opens by itself once, on the first visit to Home with a role, and from
"Take the tour" in the account menu. `Shell` draws it, so it never opens over the two editor pages.

**Home and study material.** `src/data/roles.ts` lists the material for each role. If a resource
names a `track`, it is done when every item in that track is ticked, and it has no tick of its own. The 23
tracks are listed in `src/data/quant.ts`, and most of their items are in `probstat.ts`, `neetcode.ts` and the
`*Tracks.ts` files beside it. They load after the page does, because they are large. Books we can't copy from are
numbered grids, so a student ticks numbers against their own copy.

**Today's question.** `src/data/daily.ts` has a list per role, and `src/lib/daily.ts` picks from it by
date alone, so everyone with a role gets the same one. It changes at midnight in India.

**Question bank.** `src/data/questionBank.ts` joins the `bank*.ts` files beside it: 1057 links to questions
on other sites, never the questions themselves. `src/lib/bankTopics.ts` groups a role's
questions by topic, and puts the ones that are mainly for another role last. `src/pages/QuestionBank.tsx`
shows one topic at a time and keeps its filters in the address, so Back and shared links work. When a question is also in a tracker,
`src/data/sameQuestion.ts` matches the two by their link, and ticking one ticks both. Pages in the first
download, such as Home, must not import the bank or the tracks.

**Forum.** `src/lib/forumApi.ts` has one function per route, and `src/hooks/useForum.ts` loads and
refreshes. An open page refreshes every 30 seconds, and stops after 5 minutes with nobody at the mouse or
keyboard, or the live database would never sleep. New posts are counted, not inserted, so the list doesn't
move while someone reads. In `api/src/modules/forum/service.ts`, only `selectPosts` and `selectComments`
read an author's name, and they skip anonymous rows. Use them for anything new. A comment with replies
loses its text when deleted, and keeps its place.

**Friends and challenges.** `src/components/friends/` and `api/src/modules/friends/service.ts`. Two
students are one row in `friendships`, whoever asked first. "Finished" and "expired" aren't stored: they
are worked out from the results and the time. The other person's score stays hidden until both have
finished. `starts_at` holds when a challenge was sent until the friend accepts, and then the start, so one
rule closes both after 24 hours. `challengeState.ts` decides what each person sees, and has every sentence about
when. "Solved" on the leaderboard means our own coding and SQL problems, not ticks in the question bank.

**One page per challenge.** `/mock-exam?challenge=<id>` (`ChallengeLobby.tsx`) goes from waiting for the friend, through
the countdown, to the start button and the scores, without a reload. Sending a challenge from anywhere leads there, and
so does accepting one that starts now, unless the page has unsaved work: a form or text that would be lost says so
with `useUnsaved()` (`src/lib/unsaved.ts`), and then the popup offers the paper instead. Before the start no screen
gives its day or clock time, except for challenges sent before migration 0003, whose `startsInMins` is null. No
countdown is drawn until the first reply has brought the server's clock, and `useNow()` ticks on the server's whole
seconds, so two laptops change together.

**Being told about a challenge.** `ChallengesProvider` in `src/context/ChallengesContext.tsx` is around every
signed-in page. The sidebar count, the popup, the list and the start page all read `useChallenges()`, so they never
disagree, and `useNow()`, which is the server's clock.

- *Asking.* `src/lib/asker.ts` asks for `/friends/challenges/updates` every 10 seconds while the student uses the page
  or a challenge is waiting or about to start, and every 30 seconds otherwise or in a background tab. After 30
  minutes without a sign of the student it stops, so the live database can sleep. Tabs pass their replies on to each
  other (`src/lib/tabs.ts`), so several ask no more than one. Don't add a second timer: read the provider. If the
  laptop's clock is changed under a countdown, it asks at once.
- *What counts as news* is in `notices.ts`. It also remembers in the browser, per student, what was shown. In a
  browser the student hasn't used before, only what they can still answer or start is shown.
- *Showing it.* `ChallengeNotices.tsx` loads only when there is something to show, because naming a paper needs every
  coding problem. The most pressing notice is shown in full, and the others are a link to the list. It waits while any
  tab holds it back through `src/lib/onClock.ts`, and in its own tab while a box is open. `useTimeLeft` does so for
  everything with a running clock, and `useNoInterruptions()` for the rest: an interview with Claude and the writing of
  its review, the answers of a fixed round until they are copied, and a case answer while it is checked.
- *The browser's own notifications* are off until the student presses the button on the Challenges tab or in the
  profile. They only come while the site is open in a background tab, and wait for the same work as
  the popup, but not for a box.

**Competitions.** `src/hooks/useContests.ts` merges our listings from the API with Codeforces and LeetCode,
which the browser asks directly (`src/lib/contests.ts`) and keeps for 15 minutes. LeetCode has no public
API, so we use someone else's copy of its list. Later contests are worked out from its usual schedule and
say "Expected date". If either site is down, the rest still shows and a note says what is missing. Our listings start in
`api/data/competitions.json`, and `seedCompetitions` in `api/src/modules/competitions/seed.ts` loads them.
Loading hides one that has left the file, and never changes one an admin has added, edited or removed.

**Pages outside Prepare.** The Blue Book and Competitions open on the current role, and one select widens them.
`src/hooks/useShownRole.ts` reads it from `?profile=`, where `all` means every role.

**Mock interviews are closed for now,** because they are still being worked on. `INTERVIEWS_OPEN` in
`shared/interviewsOpen.ts` is the one switch, and both the site and the API read it. While it is false:

- the menu, Home, the tour, the site guide, the leaderboard's note and what the assistant looks up leave them out, and
  `/mock-interview` leads to Home;
- the API refuses every request to `/interviews`. A tab that was open in the middle of an interview gets a message that
  says so, and keeps what was typed;
- nothing is deleted. Interviews and reviews stay in the student's browser, the counts in the table `interviews`, and the
  days in their streak;
- the unit tests of the feature still run, because they set the switch to true for themselves. `npm run test:features`
  checks that it is closed instead of using it, and so does `npm run test:live`.

To open them again, make it `true` and release. Then `npm run test:features` uses them again. New text that mentions mock
interviews has to read the switch too.

**Mock interviews, when open.** Claude plays the interviewer. `shared/contracts/interviews.ts` says what the page and the API
send each other. The conversation, what is in the box and the last ten reviews are only in the student's browser,
under their roll number, and `src/hooks/useInterviews.ts` is the one file that reads and writes them. An answer
leaves the box only once the whole reply has arrived, so a failed turn loses nothing. `INTERVIEW_ERRORS` in the
contract says what the page offers after each failure.

`?round=` opens a round before it starts, `?interview=` one that is going on or its review. `&fixed=1` is the round
without an interviewer, for when there is no key, no credit or none left today. Its questions are in
`src/data/interviews.ts`. "Your projects" is drawn from `src/data/projectQuestions.ts` each time, and
`src/lib/projectRound.ts` says which groups suit a role. Those answers stay in the page and aren't saved. Mental
maths never has an interviewer: the page marks its three sums. The advice on this page and on Mock exams is in
`src/data/advice.ts`.

**Practice.** `FOR_ROLE` in `src/lib/practiceTopics.ts` says which coding topics, SQL and cases each role is asked
for, in order. The page shows those, and everything else sits under "For other roles" in the topic list. The
arrows on a problem follow the same order.

**Practice cases.** `src/data/cases/index.ts` lists them, and the texts are in one file per kind that loads
when a case is opened. `src/pages/PracticeCase.tsx` shows the follow-up questions one at a time and the
solution last. What a student writes stays in their browser, unless they press Check my answer: see
"Feedback on a case". Their tick is a resource, so it counts for the day but not as a solved problem.

**Admin.** `src/pages/Admin.tsx` has four tabs: reported posts, competition listings, People (how many students
there are and what they use, never who) and Server (requests, delay and errors). Hiding the page protects nothing
by itself: `requireAdmin` on each route does.

**Company pages.** What each company does is in `src/data/companyMeta/`, under the exact name the Blue Book
prints. A company we couldn't identify is left out.

**Write-ups and guides.** `src/data/writeUps/` lists pages on other sites: what companies say about their own
hiring, and what students wrote elsewhere. A company's page and the third view of the Blue Book page both show
them, and load them only then. To add a link, put it in the file for its company, or in `general.ts` if it is
about none of ours. Copy the company's name from the Blue Book, set `official` only if the company published
the page, never name the student who wrote it, and run `npm run check:links write-up`. `findings.ts` holds what
several of those pages add up to for a company, with their addresses.

## Coding and SQL problems

A student writes a method. The judge calls it with real values and compares what it returns.

| File | Holds |
| --- | --- |
| `src/data/problems/` | The 28 problems, by topic |
| `src/data/coding.ts`, `src/data/examTemplates.ts` | The timed rounds made from them |
| `src/lib/harness.ts` | Turns the cases into input, and reads the output back |
| `src/lib/drivers/` | One file per language: the code wrapped around the student's method |
| `src/lib/judge.ts` | Runs it |
| `src/lib/engine.ts` | Loads SQLite or TypeScript's compiler in a worker, asks it one thing and ends it |
| `src/lib/python.ts` | Gets Python, keeps it ready and stops it when time is up |
| `src/lib/pythonWorker.ts`, `src/lib/pythonRun.ts` | The thread Python is on, and what runs one program in it |
| `src/components/exam/useServiceDown.ts` | Whether the outside service is down, to say so before anyone writes code |
| `src/data/sql.ts`, `src/lib/sqlJudge.ts`, `src/lib/sqlite.ts` | The six SQL problems, their judge, and how a query runs |
| `src/components/exam/ProblemPanel.tsx` | The statement and editor, used by practice and by timed rounds |
| `src/components/exam/CodingRound.tsx` | Only what a timed round adds: clock and fullscreen |
| `src/components/exam/RoundReport.tsx` | A round that is over: what was judged, and judging the rest later |

Python, JavaScript, TypeScript and SQL run in the student's own tab. C++, Java, Go, Rust and C# go to Judge0's public
server, and the language list says which is which.
**Run** checks the visible cases, and **Submit** adds the hidden ones. An editor opens in JavaScript until the student
picks another language, which then opens everywhere, in timed rounds too.

- **Python is Pyodide,** the real Python built for browsers. The first run downloads 5.4 MB from our own site, and
  the browser keeps it. The numbers at the top of `python.ts` and `pythonRun.ts` belong to one version, so
  `python.test.ts` fails after an update until they are right. The worker stays between runs, because starting one
  takes a second or more, and each run finds Python's modules as they were at the start. It is replaced
  after a run that hit the time limit or used much memory.
- **Python can call JavaScript,** so before any student's code runs, the worker deletes everything that reaches the
  network, storage or other tabs. The login is only in the page.
- **Python needs** iOS 16.4 (and not 18.0 to 18.5), Chrome 112, Firefox 114 or Safari 16.4. An older browser says so
  before it downloads anything.
- **A judge that is down is never a wrong answer.** A failed request or a "too many requests" reply is
  reported as `judge-down`, and doesn't count against the student.
- **An editor opens in JavaScript, not Python,** because a new student's first run in Python waits for 5.4 MB and then
  for Python to start. With a laptop slowed to a cheap phone's speed that took 29 s on good 4G and 54 s on slow 4G.
  JavaScript took 0.3 s.
- **A language that can't run says so when it is picked**, and a timed round says so before its clock starts.
  Judge0 can list its languages while it refuses every program, so the site sends it `print(1)` to find out: when
  someone picks one of those languages or opens a round, unless it answered in the last five
  minutes. While it is down the page asks again every five minutes, and Run always tries, so nothing has to be
  released when it is back.
- **All cases run in one go**, and each result is printed as it finishes. If case 6 never ends, cases 1 to 5
  still have results.
- **Language numbers differ between Judge0 servers.** `drivers/index.ts` lists several for each language,
  newest first, and we use the first one the server has. A free server can close at any time, and
  `VITE_JUDGE0_URL` points the site at another.
- **A case the student typed has no right answer to compare with**, so it shows its output and no verdict.
- **SQL rows are sorted before comparing**, because SQLite promises no order. They aren't de-duplicated, so
  a join that repeats rows still fails. Column names aren't compared. With several SELECTs, the last one counts.
- **SQL values are compared as SQLite's own text**, except that `24.0` and `24` count as the same.
- **What a method returns is compared as text, written by the type it should have.** In Python and JavaScript a number
  given as text is wrong, and a tuple, or a 1 for true, is fine.
- **SQLite and TypeScript's compiler are downloaded at the first Run that needs them**, from our own site: about
  400 KB and 850 KB. The security policy allows workers only from a Blob, so `engine.ts` makes a Blob that imports the
  file. A query gets a new database, 64 MB and 6 seconds.
- **Student code gets the language and nothing of the browser.** The worker in `judge.ts` deletes everything not in
  `KEPT` first, so there is no network, storage or other tab. Only `import()` can't be taken away: the security policy
  limits it to our own site, without the login. What a program prints, and each result, is cut at 100,000 characters.
- **TypeScript only loses its types.** Then it runs exactly like JavaScript. A type error doesn't stop it.
- **Fullscreen can only start from a click**, which is why a round opens on a start screen. Some browsers
  offer it and then refuse, so the round asks for it back only if it was really given. iPhones have none: the round
  runs without it and says so before it starts.
- **On a phone,** opening another app or locking the screen counts like switching tabs, because the browser reports
  them the same way. So the round keeps the screen on, or reading for a minute would count (`src/lib/proctor.ts`).
- **The editor** (`CodeEditor.tsx`) is an invisible textarea over a coloured copy of the same text. Both
  need the same font, line height, padding and wrapping, or the cursor drifts. Edits go through
  `execCommand`, which is the only way to keep Ctrl+Z working. Escape leaves the editor, since Tab indents.

Every problem is proved before it ships: `docs/AUTHORING-PROBLEMS.md` says how.

## Mock papers

The multiple-choice papers live on the server, in `api/src/modules/exams/`.

- `api/data/questions/` has nine files, one per subject. `bank.ts` checks every question when the API
  starts, and refuses to start if one breaks a rule.
- `papers.ts` lists the eight papers: which subjects, how many questions from each, and how hard. A paper
  without enough questions behind it is hidden. `mentalMaths.ts` makes up its sums.
- Starting a paper picks a random `seed`, which decides the questions and the order of the options. The
  site gets no answers. Nothing about the start is saved.
- Submitting sends the seed back. The server draws the same paper again, marks it, and returns the answers
  with explanations.
- In a challenge, the seed is the challenge's id, so both students get the same paper.
- Mock exams lists the current role's papers, then the ones it borrows (`BORROWED_PAPERS` in
  `src/data/examTemplates.ts`). `?paper=` opens one and `?challenge=` opens a challenge, whatever the role is.
- If the question files change while someone is taking a paper, it can't be marked and they have to start
  again. Don't deploy new questions while people are testing.

A paper under way is kept in the browser too, with its start time, so a reload carries on at the same question and the
clock keeps running (`openPaper` in `src/components/exam/unsent.ts`). That copy is the only one: with the paper open in
two tabs, every change and the end of the time start from it, and once it is gone the other tab has handed the paper in.

Finished work is kept in the browser until the server has it, so a lost connection doesn't lose a paper: answers in
`src/components/exam/unsent.ts`, coding rounds in `endedRounds.ts` beside it. A coding round is judged in the
browser and sent to `/attempts` with the submitted code, but only once the judge has answered for all of it. Until
then My attempts lists it as "Not judged yet", in that browser only, and the student has it judged from its report.

A finished paper or round is one row in `attempts`, with a copy of everything the student saw and picked, so
changing a question later doesn't change an old review. Its key is the student and the challenge's id, or the
seed, so sending it twice saves it once. Challenges finished before this table existed have only a score. Their
questions can be drawn again from the challenge's id, but only while the paper still has the `fingerprint` noted in
`api/src/modules/attempts/beforeAttempts.ts`. Changing a question file ends that for its papers, on purpose.

## Blue Book

The 182 entries are in `api/data/bluebook/`, and only signed-in students get them. A field the book leaves
out stays empty on screen, never a zero or a guess. `shared/bluebookInsights.ts` reads numbers out of the
printed text, for the site and the API alike.

In `api/src/modules/bluebook/`, `question.ts` reads companies, roles, branches and seasons out of a few words,
`search.ts` finds the closest entries with Postgres text search, and `numbers.ts` works out counts, medians and
extremes from all of them. Only the assistant uses these three.

`search.questions.ts` has questions students ask, with the entries that answer them. A test checks that the
search finds one of those in its top 5, and lists the one question it is known to miss. When a student asks
something it gets wrong, add that question there.

The API reads entries from the code. The `bluebook_entries` table is only for searching, and `loadBluebook`
in `seed.ts` keeps it in step.

## Assistant

`/assistant` is a chat with Claude Haiku 5.5, in `api/src/modules/assistant/`:

1. `service.ts` counts the question, 12 a day for each student, and puts together what Claude gets: the question,
   the latest part of the chat, today's date, the role and the company the chat was opened from. Nothing about
   who is asking.
2. `claude.ts` sends that with the rules and four tools. Claude picks a tool, we run it and send back the result,
   at most twice, and then it writes. Every piece goes to the browser as it arrives.
3. `tools.ts` has the four tools: search the Blue Book, work out a number from it, list open competitions, and
   list what we have to prepare with. Claude can read nothing else, so a mock paper's answers, hidden tests and
   other students can't come out, whatever someone types. Keep it that way: a new tool never returns those.
4. `material.ts` is the last tool's data. It reads the same files in `src/data/` as the pages do.

We chose tools over looking things up first because of follow-ups. "And for mechanical?" means nothing to a
search, but Claude knows from the chat what to look up. Counts come from `numbers.ts`, so Claude does no sums.

The chat is kept in the browser's memory (`src/hooks/useAssistant.ts`) and sent along with each question. A student
can change it on the way, including the assistant's side. That gains nothing, because what can be looked up
doesn't depend on it.

`npm run try:assistant` has ten conversations with a real key and prints the replies, how long the first word took, and
what they cost.

## What everything with Claude shares

The assistant, the feedback on cases and the interviewer all use `api/src/ai/`:

- `key.ts` finds the key. On Lambda it is in Secrets Manager. On a laptop it is `ANTHROPIC_API_KEY`, which can stay
  empty: the pages then say that it isn't switched on.
- `claude.ts` has the model and the two ways to ask it: `streamReply` for words as they are written, `askForJson` for a
  reply in one piece with a fixed shape. When Claude is too busy and says how long to wait, both wait and send the
  request once more, if that leaves 20 seconds for the reply and the student has no text yet.
- `failure.ts` turns each way Claude can fail into a line for the log and a reason. Each feature has its own words for the
  student for each reason.
- `usage.ts` counts what each student used today, in the table `ai_usage`. Each feature has its own limit.
- `reply.ts` sends a reply line by line and stops the work before Lambda or the browser would.

A new feature with Claude uses these, and its address goes into `CLAUDE_ROUTES` in `shared/contracts/admin.ts`, or the
Server tab calls it slow. Work out what it costs in `infra/README.md`: all of them share one limit of $40 a month.
`npm run dev:stand-in` starts the site with a stand-in for Claude, so all three can be worked on without a key.

If a student closes the page during a streamed reply, a laptop stops Claude and writes no request line. Lambda isn't
told: the reply goes on to its end and counts as a normal request. In neither case is it an error.

On Lambda, `api/src/lambda.ts` sends every answer as a stream, pages and files too, because a function's address
works either one way or the other.

## Feedback on a case

On a written case, Claude Haiku 5.5 checks what the student wrote. It does the same for the items in
`src/data/daily.ts` of the kinds `guesstimate` and `case`. Those cases give no figures, so they have rules of their own,
and an answer without sums is not marked down. It is in `api/src/modules/feedback/`:

1. `service.ts` counts the check, 10 a day for each student, apart from the assistant's questions.
2. `instructions.ts` writes the two texts that the model gets: the rules for that kind of case, and then the case, our
   solution, its common mistakes and the answer. Nothing about who is asking. If the student hasn't opened our
   solution, the model is told not to give it away.
3. `claude.ts` sends them and checks the shape of the reply against `reply.ts`. It is the only file here that knows
   about Claude. For a local model, write another `Marker` and pass it in `routes.ts`.
4. `check.ts` decides what the student sees. A problem or praise about words that aren't in the answer is dropped. So
   is a problem that only tells a wrong sum again, and praise for words that a problem is about. Until the student
   opens our solution, a corrected sum that is mostly made of numbers they don't have is left out.
5. `sums.ts` works out every sum. The model only copies them from the answer, because it is bad at arithmetic. A sum
   is called wrong only when all its numbers are in the answer, so a copying mistake can't become the student's. When
   one sum is wrong, the later sums that use its result are worked out again, down to the last one. The model copies
   12 sums at most, so `plainlyWrong` looks for the ones it left out, but only where they can be read in one way.

What the code can't check is whether a problem is a real one. That depends on the rules, so after changing them run
`npm run try:feedback`, which needs a key. It has the answers in `scripts/feedback-answers.json` checked and prints each
with what to look for. `npm run try:feedback -- --write requests.json` needs no key: it only writes what would be sent.

On the page, `useAnswerCheck.tsx` in `src/components/feedback/` has all of it for both pages. `src/hooks/useFeedback.ts`
sends the answer and keeps the last feedback in the browser, by roll number and case, or by day for today's question,
together with the answer it is about. That is how the page knows that the answer has changed since. Parts of the
answer are marked by an invisible copy of its text over the box, in `src/components/feedback/AnswerBox.tsx`, since a
textarea can't mark words. The two must keep the same font, padding and wrapping.

The answer and the feedback are never saved or logged on the server.

## Mock interviews

Closed for now: see "Mock interviews are closed for now" under Features.

Claude Haiku 5.5 plays the interviewer. It is in `api/src/modules/interviews/`:

1. `questions.ts` has the questions of each round from `src/data/`, and `notes/` what the interviewer knows about each:
   the right answer, common mistakes, what to push on and a hint. The notes stay on the server until the review.
2. `service.ts` decides everything that a model could get wrong or a student could fake: whose turn it is, when a question or
   the round is over, and the limits. It stores counts and our ids in the table `interviews`, and no words.
3. `instructions.ts` writes what the model gets for a turn, a hint and a review. Nothing about who is asking.
4. `check.ts` reads the model's reply. A turn starts with PUSH or MOVE, which the student never sees. After MOVE, or
   without either word, our next question follows word for word. In a review, what quotes words that the student never
   wrote is dropped. An answer that it calls good stays good with one small problem, and needs work from two on.
5. `sums.ts` finds the sums in an answer and has the code for case feedback check them, so the model doesn't have to.
6. `claude.ts` is the only file that knows about Claude. For a local model, write another `Interviewer` and pass it in `routes.ts`.

After changing the rules or the notes, run `npm run try:interviews -- conversations.json`, which needs a key. With
`--write requests.json` it needs none: it only writes what would be sent, and `--replies replies.json` puts another model's
answers to those requests through our checks.

## The live database is stricter

PGlite on a laptop allows things that Aurora's Data API refuses: answers over 1 MB, rows and statements over
64 KB, and lists as values. That is why the forum list cuts long posts, big saves go 500 rows at a time, and
target roles are stored as JSON. The `drizzle-postgres` skill has the full list. Aurora also sleeps after
30 minutes without use and takes 15 to 30 seconds to wake. The API says so at once, and `src/lib/api.ts` asks again for a
minute, while `WaitingNote`, or the open dialog, tells the student why (`src/lib/waiting.ts`). Pass `quiet` to `api.get`
for a check they didn't ask for, such as one on a timer, or the note covers what they are doing. The sign-in page starts
waking the database as soon as it opens (`src/lib/wake.ts`).

## Styling

- Every colour is a variable in the first `:root` block of `src/index.css`. Use the Tailwind names made
  from them, such as `text-muted` and `bg-accent`. The `nav` ones are for the sidebar and other areas that are dark in
  both themes.
- **Light and dark.** `:root[data-theme='dark']`, below that block, gives the same variables their dark values. So a
  component never asks which theme it is in, and never uses `dark:` or `bg-white`. `raised` is the chosen one of a few, as
  in `Tabs`. `paper` stays white, behind company logos. In dark, `shadow-float` also makes the surfaces inside it lighter,
  so that a menu or a dialog looks nearer than the page. A page is always printed light.
- A script in `index.html` sets the theme before the first paint, and `src/lib/theme.ts` keeps it. The choice is saved in
  the browser as `ipd.theme`. With nothing saved it follows the device. After a change to that script, put its new hash in
  `infra/content-security-policy.ts`.
- `src/lib/palette.test.ts` fails when text is too faint in either theme or a new colour has no dark value. When you put
  text on a background it wasn't on before, add the pair there.
- `accent` (marigold) is for the main button and the current place. It is too light for text or thin lines on
  a light page, so links use the `link` class, and progress, choices and focus use `mark`. `correct` (green) only means
  correct, solved or done: a done box is `<Tick tone="correct">`, and a filter is a plain `<Tick>`.
- Only code has other colours, in the `--code-` variables.
- The last frame of an animation must not set `transform`, not even to `none`. It would trap every
  `position: fixed` box inside that element, including dialogs.
- The motions the site uses, and where nothing may move, are in
  `.claude/skills/interface-polish/feedback-and-motion.md`.
- Dialogs are drawn straight into `<body>` for the same reason. Use `Modal`, which also handles focus and
  Escape.
- Put `tabular-nums` on numbers that change or line up, never on the whole page.
- A grid or flex child that holds long text needs `min-w-0`, or it pushes the page sideways.

### Phones

One site, with the same addresses and components, from 360 px up. There is one switch: Tailwind's `lg`, 1024 px.
From there up it is the laptop's site. Below it, `max-lg:` changes sizes and places, and `useWide()` is false for the few
things a phone gets instead of something else. Use the class when you can: it can't be wrong on the first paint.

- **Menu.** `Nav.tsx` draws the sidebar, and on a phone the bar at the top: "Menu" opens every page, and the role
  they prepare for is always beside it. The tour opens the menu, because what it points at is in there.
- **Shared parts.** Each decides once how it becomes narrow. `Table` turns into rows, so give each `Td` its `label`, and
  `main` to the one that names the row. `TopicNav` becomes a select, `FilterBar` puts two controls on a line, and
  `Sideways` holds what has to stay wide and says that it scrolls.
- **Lists.** Give the row `stack-row` and the part with the name `stack-main`: on an upright phone the rest goes below it.
- **Fingers.** `src/index.css` makes buttons and fields 44 px high there. A small link gets `tap`, which adds the room
  without moving anything. Text in fields is 16 px, or an iPhone zooms in.
- **The phone's own parts.** Something sticky starts at `top-(--bar)`. Something fixed at the bottom stays above
  `--safe-bottom` and `--keyboard`, which `src/lib/keyboard.ts` keeps for iPhones.
  `useAboveKeyboard()`, on the box around a field and its button, keeps both in sight while they type.
- **Code.** A problem shows its text or the editor, one at a time, and goes to the result after a run. `straightQuotes` turns
  the curly quotes an iPhone types back into ones that code accepts. Put it on any new field for code.
- **When a press swaps the page** for another at the same address, such as a paper for its result, call `phoneToTop()`.
  `Shell` does it when a list opens something with `?paper=`, `?round=` and the like: add a new one to `OPENS` there.
- **On its side,** a phone is 360 px high or less. `low:` is for that, and for a phone with its keyboard open.

## A file that doesn't arrive

A busy server can refuse a file of the site, and a release removes the old ones. The page then reloads by itself, at most
twice, and after that says what to do.

- **The main script or stylesheet:** the script in `index.html`. Nothing else runs yet, so it can't be a file of its own.
  The security rules allow it by its hash, and `npm test` fails until `infra/content-security-policy.ts` has the new one.
- **A page's file:** `ErrorBoundary`, with `src/lib/missingFile.ts`. It reloads only where the page is already gone, stops
  when the student goes elsewhere, and waits for saves and replies from Claude on their way. What only the open tab knows,
  such as the assistant's chat, needs `beforeReload()`.
- **A part of a page** that loads later, with `lazy()`: if a student could be writing on that page, catch its failure as
  `TourOpener.tsx` does. Without that the whole page goes, and what they wrote with it.
- **Code or data that a part of a page needs,** with `import()`: wrap it in `loadPart()`, which asks again, and show an error
  with a retry if it fails, as `useTrackProgress.ts` does.

`npm run test:features -- missing` checks all of this.

## Where to change what

| To change | Edit |
| --- | --- |
| What the API accepts or returns | `shared/contracts/` first, then both sides |
| A table | `api/src/db/schema.ts`, then `npm run db:generate` |
| Add a page | `src/pages/`, a `<Route>` in `src/App.tsx`, and its group or `TITLES` in `src/components/layout/Nav.tsx` |
| Add an API feature | A folder in `api/src/modules/`, and a line in its `index.ts` |
| Study material | `src/data/roles.ts`; tracks in `quant.ts` and the files it imports |
| Question bank links | `src/data/bank*.ts`, one file per subject, then `npm run check:links` |
| Write-ups and guides | `src/data/writeUps/`, then `npm run check:links write-up` |
| Today's question | `src/data/daily.ts` |
| Coding and SQL problems | `docs/AUTHORING-PROBLEMS.md` |
| Practice cases | `src/data/cases/`; `docs/AUTHORING-PROBLEMS.md` says how |
| Mock paper questions | `api/data/questions/` |
| Which mock papers exist | `api/src/modules/exams/papers.ts` |
| Which papers a role borrows | `BORROWED_PAPERS` in `src/data/examTemplates.ts` |
| Timed coding rounds | `src/data/coding.ts` and `src/data/examTemplates.ts` |
| Whether mock interviews are open | `shared/interviewsOpen.ts` |
| Interview questions | `src/data/interviews.ts`, and `projectQuestions.ts` for the project round |
| Advice on Mock interviews and Mock exams | `src/data/advice.ts`. Each line links to who says it |
| Competitions | The Admin page, or `api/data/competitions.json` |
| Contest feeds | `src/lib/contests.ts` |
| An outside address the site loads or calls | The code, and `infra/content-security-policy.ts` |
| The script written in `index.html` | It, and its hash in `infra/content-security-policy.ts` |
| Anything on AWS | `infra/`, then `npm run release` |
| Blue Book entries | `api/data/bluebook/` |
| How the assistant answers | `RULES` in `api/src/modules/assistant/claude.ts` |
| What the assistant can look up | `api/src/modules/assistant/tools.ts` |
| How answers to cases are checked | `api/src/modules/feedback/instructions.ts` |
| How the interviewer talks and reviews | `api/src/modules/interviews/instructions.ts` |
| What the interviewer knows about a question | `api/src/modules/interviews/notes/` |
| What counts toward a streak | `api/src/modules/me/service.ts` and the `logActivity` calls in `src/` |
| The tour and the site guide | `src/components/tour/steps.ts` and `src/pages/Guide.tsx` |
| What each role sees in Practice | `FOR_ROLE` in `src/lib/practiceTopics.ts` |
| When and how a student hears of a challenge | `notices.ts` and `ChallengeNotices.tsx` in `src/components/friends/` |
| Colours, text sizes and corners | `src/index.css` |
| Buttons, dialogs, badges, tabs | `src/components/ui/` |
