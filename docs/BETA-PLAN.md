# Beta plan

A web app for laptops and phones, for a small group of testers, live on Thursday 31 December 2026.

## In

- Sign-in with an `@smail.iitm.ac.in` address. Profile, progress and streaks saved to the account.
- Forum, friends (requests, leaderboard) and competitions with real listings.
- Challenges between friends, which start when both agree and are announced on whatever page the other one has open.
- Blue Book: browse and compare its 182 entries.
- Assistant: a chat that answers from the Blue Book, our competitions and our study material.
- Feedback on what a student writes for a practice case.
- Question bank page and checked resources for every role.
- Practice, SQL and the daily challenge.
- Mock papers: eight multiple-choice papers marked on the server, and timed coding rounds scored in the
  browser. Each multiple-choice attempt draws random questions from `api/data/questions/`, except mental
  maths, which makes up its sums.
- An admin page for reported posts and competitions.

## Out

Mock interviews by typing, where Claude asks, follows up and reviews. They are built, but closed for everyone while we work
on them. `shared/interviewsOpen.ts` opens them.

AI resume review, camera proctoring, spoken mock interviews, direct messages, an app to install,
contest reminder emails, and our own code judge. Python, JavaScript, TypeScript and SQL run in the
student's browser, and the other languages keep using the public Judge0 server. This repo is
public, so a determined student can find the hidden tests and the mock paper answers in it. That is
acceptable for practice, not for real exams.

## How it runs

| Part | On your laptop | Live |
| --- | --- | --- |
| Site | Vite | The same Lambda function as the API |
| API | Fastify | The same Fastify app on Lambda |
| Database | Postgres inside Node (PGlite) | Aurora Serverless Postgres, over its Data API |
| Sign-in | A stand-in for Cognito that shows the code on the page, or any roll number with no password | Cognito |
| Assistant, feedback on cases and the interviewer | Not switched on, unless you add a Claude key | Claude Haiku 5.5 through the Claude API |

Everything on AWS is in Mumbai (`ap-south-1`). The site's address is https://prep.tensors.in, once the steps in
`infra/README.md` are done. CloudFront may come in front for the public launch. What students ask
the assistant, and what it looks up for them, goes to Anthropic, outside AWS, without names, emails or roll numbers.
So does an answer to a practice case, when the student asks to have it checked. What they type in a mock interview
would too, but those are closed for now.

The live database sleeps after 30 idle minutes, and the first request then takes 15 to 30 seconds. Pages show
a loading state and ask again for a minute. We keep it awake during testing hours.

## Dates

| Day | Goal |
| --- | --- |
| Thu 24 | A first version of every feature works on a laptop. |
| Fri 25 | API, database and sign-in running on AWS. |
| Sat 26 | Progress, streaks, profiles and forum checked on AWS. |
| Sun 27 | Friends, challenges, mock papers and competitions checked on AWS. |
| Mon 28, Tue 29 | Blue Book answers, question bank, resources, mock paper questions. No new features after Tuesday night. |
| Wed 30 | Five to ten students test it. Every competition's date checked again. Bug fixes and a security check. |
| Thu 31 | Beta goes live. |

If we fall behind, cut in this order: friend challenges, then the assistant (keep browsing and
analysis). Never cut sign-in, saved progress or the security check.

## Who does what

| Person | Owns |
| --- | --- |
| Madhav | AWS, database, sign-in, progress and streaks, Blue Book, deployments, final review |
| Yadhu | Forum, profiles, friends |
| Joel | Competitions, question bank, mock paper questions, resources, look and feel |

Owning an area means you answer for it, not that nobody else may touch it. Madhav can pick up any task;
say so in the group first, so two people don't build the same thing.

## Testers

Every feature is tried by four made-up accounts: three students with past activity and one admin.
`npm run test:features` has them use the whole site in Chrome and prints what worked. Run it after any
change. `npm run testers` puts them in your own local database, to look around as them. Whoever adds a
feature adds its checks. Languages that need the outside service, real emails, AWS and AI answers aren't
covered, so try those by hand.

## Pull requests

GitHub type-checks, tests and builds every pull request, and looks for known security holes in our
packages. Claude then reviews it, and Madhav approves it. Work collects on `beta`. `main` only gets what is
ready to go live.
