# Beta plan

A laptop-only web app for a small group of testers, live on Thursday 31 December 2026.

## In

- Sign-in with an `@smail.iitm.ac.in` address. Profile, progress and streaks saved to the account.
- Forum, friends (requests, leaderboard, challenges) and competitions with real listings.
- Blue Book: browse, compare, and ask questions that are answered from its 182 entries with sources.
- Question bank page and checked resources for every role.
- Practice, SQL, daily challenge and mock exams as they are today, polished.

## Out

AI resume review, camera proctoring, AI mock interviewer, direct messages, phone layouts, contest
reminder emails, and our own code judge. Coding problems keep using the public Judge0 server, and their
hidden tests can still be found by a determined student. That is acceptable for practice, not for real
exams.

## How it runs

| Part | On your laptop | Live |
| --- | --- | --- |
| Site | Vite | S3 and CloudFront |
| API | Fastify | The same Fastify app on Lambda |
| Database | Postgres inside Node (PGlite) | Aurora Serverless Postgres, over its Data API |
| Sign-in | A stand-in for Cognito that shows the code on the page, or any roll number with no password | Cognito |
| Blue Book answers | Search results only | Claude on Bedrock |

Everything on AWS is in Mumbai (`ap-south-1`), except that Bedrock may answer from another region, so
no names or roll numbers are sent to it.

The live database sleeps when idle, and the first request then takes 15 to 30 seconds. Pages must show
a loading state and not give up early. We keep it awake during testing hours.

## Dates

| Day | Goal |
| --- | --- |
| Thu 24 | Repo arranged. Features that need no AWS account under way. |
| Fri 25 | API, database and sign-in running on AWS. |
| Sat 26 | Progress, streaks, profiles and forum on the real API. |
| Sun 27 | Friends and competitions. |
| Mon 28, Tue 29 | Blue Book answers, question bank, resources. No new features after Tuesday night. |
| Wed 30 | Five to ten students test it. Bug fixes and a security check. |
| Thu 31 | Beta goes live. |

If we fall behind, cut in this order: friend challenges, then Blue Book answers (keep browsing and
analysis). Never cut sign-in, saved progress or the security check.

## Who does what

| Person | Owns |
| --- | --- |
| Madhav | AWS, database, sign-in, progress and streaks, Blue Book, deployments, final review |
| Yadhu | Forum, profiles, friends |
| Joel | Competitions, question bank, resources, look and feel |

Owning an area means you answer for it, not that nobody else may touch it. Madhav can pick up any task;
say so in the group first, so two people don't build the same thing.

## Pull requests

GitHub type-checks, tests and builds every pull request. Claude then reviews it, and Madhav approves it.
Work collects on `beta`. `main` only gets what is ready to go live.
