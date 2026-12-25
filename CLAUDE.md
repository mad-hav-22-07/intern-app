# Internship Preparation Drive

A prep site for IIT Madras students going into internship season. The beta is due on
31 December 2026 and works on laptops and phones. Scope and dates are in `docs/BETA-PLAN.md`.

## Start here

1. Ask who you are working with, then open `docs/team/<NAME>.md` and take the first unticked task.
2. Branch from `beta`: `git switch beta && git pull && git switch -c yadhu/forum-search`.
3. Run `npm run dev`. The site is on http://localhost:5173 and the API runs beside it with its own
   local database. Nothing else needs installing.
4. Run `npm run check` before you say a task is done. Then click through the change in a browser.
5. Open a pull request into `beta`. Never push to `main` or `beta` directly.

The three people here are learning. Explain what you changed and why in plain words.

## Where things live

| Folder | What it holds |
| --- | --- |
| `src/` | The React site. `pages/` has one file per route, `components/ui/` is the design system. |
| `api/src/modules/<feature>/` | One folder per backend feature: `routes.ts`, `service.ts` and its tests. |
| `api/src/db/schema.ts` | Every database table. |
| `shared/` | `contracts/` holds the shape of every request and response. Both sides use it. |
| `scripts/` | Checks for the coding problems, plus one-off jobs. |
| `docs/` | `API.md` lists every route. `ARCHITECTURE.md` explains the frontend. |

To change what the API accepts or returns, edit `shared/contracts/` first; both sides then fail to
compile until they agree. After changing `schema.ts`, run `npm run db:generate` and commit the new
file in `api/drizzle/`. Never edit a migration that is already on `beta`.

## Security rules

- The user is always `request.user`. Never take a user id from the request to decide who is asking.
- Every query on personal rows filters by `request.user.id`. Add a test where a second student tries
  to read or change the first one's data and fails.
- Never send another student's email or CGPA. Never send the author of an anonymous post, even to admins.
- Validate every input with a Zod schema from `shared/contracts/`. Use Drizzle's query builder, and
  never build SQL from strings.
- No secrets in code, commits, or any `VITE_` variable: everything in the browser is public.
- This repo is public. The Blue Book PDFs never go in it.
- Show user-written text as text. No `dangerouslySetInnerHTML`.

## AWS rules

The AWS account also runs other projects.

- Never sign in as root, and never put root credentials on a laptop, in GitHub or in chat.
- Everything we create is in a CDK stack named `internapp-*`, in `ap-south-1`, tagged `project=internapp`.
- Never change, stop or delete anything outside those stacks, and never edit account-wide settings.
  If something of ours seems to need that, stop and ask Madhav.
- Run `cdk diff` and read it before every deploy.

## Interface

- Use the components in `src/components/ui/` and the colours in `src/index.css`. No colours outside
  `src/index.css`, and no new shadows, fonts or component libraries.
- Every page has the same frame, top to bottom: `PageHeader`, `FilterBar`, then the content. `Shell` sets the edges.
- Pages under Prepare show only the current role, which comes from `useRole()`. None of them has a role filter.
- One primary button per view. Icons only where they help someone find something.
- Every list needs four states: loading, empty, error with a retry, and full. Long names and a list
  of 200 must not break the layout.
- One site that adapts, from 360 px (a phone) to 1920 px. Below 1024 px it is the phone's: `max-lg:` in a class,
  `useWide()` in code. The shared parts in `src/components/ui/` do most of it. See "Phones" in `docs/ARCHITECTURE.md`.
- On a phone nothing scrolls sideways but code and wide figures, things to press are 44 px high, and nothing needs a
  mouse over it. `npm run test:features -- phone` checks the first two at every address.
- No sample people, invented numbers or fake activity. An empty state with a next step is better.

## Writing

- Say the specific thing: "3 friends solved today's challenge", not "Boost your prep journey".
- Sentence case. No emoji, exclamation marks, "seamless", "unlock", "elevate" or "supercharge".
- Errors say what happened and what to do next.

## Code

- Match the file you are in. Two-space indent, single quotes, no semicolons.
- Comment only what the code can't say, in one or two lines. No comment that repeats the code, no
  section banners, no essays.
- No helper for something used once, no options nobody passes, no try/catch that hides an error.
- Delete what you replace. No commented-out code, no `-v2` files.
- Test behaviour a student would notice or an attacker would try.
- Add a package only if the task can't reasonably be done without it, and say so in the pull request.
