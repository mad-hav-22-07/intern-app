# Architecture

How the site is put together. File names are inside `src/` unless they start with `api/`. The API's routes are
in [API.md](API.md), and what runs where is in [BETA-PLAN.md](BETA-PLAN.md).

## Pages

`App.tsx` is the route table. Every page except the login pages needs a signed-in student, and shows
inside the sidebar in `components/layout/Shell.tsx`. The two problem editors fill the window instead.

| Path | File in `pages/` | What it is |
| --- | --- | --- |
| `/login`, `/reset-password` | `Login`, `ResetPassword` | Sign in, sign up and set a new password |
| `/` | `Dashboard` | Today's challenge, study material for a role, and what is coming up |
| `/daily` | `Daily` | Today's challenge for each role |
| `/practice` | `Practice` | Every coding and SQL problem, with filters |
| `/practice/:problemId` | `PracticeProblem` | One coding problem in the editor |
| `/practice/sql/:problemId` | `PracticeSqlProblem` | One SQL problem in the editor |
| `/questions` | `QuestionBank` | Links to practice questions on other sites |
| `/study/:trackId` | `StudyTrack` | A book, course or puzzle site, with a tick for every item |
| `/mock-exam` | `MockExam` | Timed papers and coding rounds |
| `/mock-interview` | `MockInterview` | Interview questions to answer out loud or in writing |
| `/blue-book`, `/blue-book/:companyId` | `BlueBook`, `BlueBookCompany` | How companies hired in past seasons |
| `/competitions` | `Competitions` | Our listings with the Codeforces and LeetCode contests, and a calendar |
| `/forum`, `/forum/:postId` | `Forum`, `ForumThread` | Posts and comments |
| `/friends` | `Friends` | Friends, leaderboard and challenges |
| `/profile` | `Profile` | Details, target roles, streak and progress |
| `/admin` | `Admin` | Reported posts and competition listings. The API checks `isAdmin` on every admin route. |

## Where data comes from

- **The student's own data** (profile, ticks, streak) loads once into `context/AppContext.tsx`, and again
  when they come back to the tab. A tick shows at once and is undone if the save fails; `lib/account.ts`
  sends saves one at a time, in order.
- **Lists such as posts, friends and Blue Book entries** are loaded by the page that shows them, through
  `lib/api.ts`.
- **Study material, questions and coding problems** are files in `data/`, built into the site.
- **Filters** live in the address, so Back and shared links keep them. `hooks/useFilterParams.ts` does this
  without losing letters typed quickly.

An id in `data/` is what a student's tick is saved under. Changing one clears that tick for everybody.

## The coding judge

A student writes a method, as on LeetCode. The judge calls it with real arguments and compares what it
returned. Anything they print comes back separately.

| File | Does |
| --- | --- |
| `lib/drivers/<language>.ts` | The code wrapped around the student's method, one file per language |
| `lib/drivers/index.ts` | The list of languages. `Lang` comes from it. |
| `lib/harness.ts` | Turns the cases into input, and the output back into results |
| `lib/judge.ts` | Runs the program |
| `lib/sqlJudge.ts` | Runs SQL problems on SQLite |
| `components/exam/ProblemPanel.tsx` | Statement and editor, shared by Practice and the coding rounds |
| `components/exam/CodingRound.tsx` | The clock, fullscreen and counts around a round |

JavaScript runs in a Web Worker in the tab. The other seven languages go to Judge0's public server, which
`VITE_JUDGE0_URL` can change. Four things to keep:

- **A judge that is down is never a wrong answer.** It is reported as `judge-down`, and the page says so.
- **All cases run in one program**, and each result is printed as it finishes. A solution that hangs on case
  6 still has answers for the first five.
- **SQL rows are sorted before comparing**, because SQLite promises no order without `ORDER BY`. Duplicates
  are kept, so a join that repeats rows still fails.
- **Judge0's language ids differ between servers.** Each language lists several, and the first one the
  server knows is used.

Results are worked out in the browser, so they are fine for practice and not for a real exam.

`lib/proctor.ts` counts what a browser can see during a round: leaving fullscreen, hiding the tab, and
refused pastes. `requestFullscreen()` only works from a click, which is why a round opens on a button.

To add a language, write its driver, run `npm run verify:driver -- <language>`, then add it to the list. To
add a problem, follow [AUTHORING-PROBLEMS.md](AUTHORING-PROBLEMS.md).

## Theme

Every colour is a variable in the `:root` block of `index.css`. The page is white; near-black and bright
green belong to the sidebar, through the `--nav` variables. There is one theme.

Things that appear after a click use `anim-in` or `anim-fade`. Nothing else moves, and both are off for
students who ask their laptop for less motion.

Two things that look like tidying and break the site:

- **Don't end an animation on `transform: none`.** The last frame stays, and any transform makes `fixed`
  children position themselves against that element instead of the window.
- **Don't turn on `tabular-nums` for the whole page.** Inter then widens the hyphen, so "10-12 weeks" reads
  "10 - 12 weeks". Put it on the numbers that line up.

## Where to change what

| To change | Edit |
| --- | --- |
| Study material for a role | `data/roles.ts` |
| A book or course with a tick per item | `data/quant.ts`, `data/probstat.ts` or `data/neetcode.ts` |
| Practice questions on other sites | `data/questionBank.ts`, then `npm run check:links` |
| Daily challenges | `data/daily.ts` |
| Coding rounds | `data/coding.ts` and `data/examTemplates.ts` |
| Multiple-choice papers | The questions in `api/data/questions/`, and the papers in `api/src/modules/exams/papers.ts` |
| Interview questions | `data/interviews.ts` |
| Competitions | The Admin page |
| What counts toward a streak | `logActivity()` calls here, and the daily limits in `api/src/modules/me/service.ts` |
| Who is an admin on your laptop | `npm run make-admin -- <roll number>` |
| The sidebar | `NAV` in `components/layout/Shell.tsx` |
