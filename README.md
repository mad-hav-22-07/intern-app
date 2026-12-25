# Internship Preparation Drive

A prep site for IIT Madras students going into internship season. Students pick the roles they want and
get study material, coding and SQL problems, mock papers, a forum, friends, competitions, and the Blue
Book of how companies hired in the last three seasons. The beta goes live on 31 December 2026, for
laptops and phones.

## Run it

You need Git and Node.js 24. Node 22 also works. With nvm, `nvm install` picks the version in `.nvmrc`.

```bash
git clone https://github.com/mad-hav-22-07/intern-app.git
cd intern-app
git switch beta
npm run setup
npm run dev
```

Open http://localhost:5173. `npm run setup` installs packages, creates `.env.local` and builds once.
`npm run dev` starts the site, and the API with its own small database. On Windows, use Git Bash.

**Sign in** with any roll number, such as `ME23B000`. There is no password on a laptop. To be a second
student at the same time, open a private window.

**Become an admin** to see reported posts and edit competitions. Sign in once, stop `npm run dev`, then:

```bash
npm run make-admin -- me23b000
```

**Start again with an empty database** by stopping `npm run dev` and deleting `.data/`.

The settings in `.env.local` can stay empty. Leave the two Cognito ones empty on a laptop, because the
local API only knows the sign-in above.

## Try it as four students

Two commands use the same four made-up accounts: Asha, Bala and Chitra are students, and Divya is an admin.

**`npm run test:features`** checks that everything still works. The four of them use every feature in a real
Chrome, side by side, in a little over a minute. It prints a line for each check. If one fails, it says what it
expected and what it saw, and saves a picture in `tester-pictures/`. It has its own site and database, so
`npm run dev` can stay open. You need Google Chrome. To run only some, name them:
`npm run test:features -- forum friends`.

**`npm run testers`** adds the four to your own local database, so you can click around as them. Stop
`npm run dev` first. It prints who to sign in as and what to look at. Running it again puts them back to how
they started, and leaves everyone else alone.

The checks are in `scripts/testers/features/`, one file per feature. When you add a feature, add its checks
there.

## Commands

| Command | Does |
| --- | --- |
| `npm run check` | Type-checks, runs the tests and builds. Run it before every pull request. |
| `npm run test:features` | Uses every feature in Chrome as four testers. Run it after any change. |
| `npm run test:live -- rehearse` | Rehearses the test of the live site on this laptop. `infra/README.md` says how to run the real one. |
| `npm run testers` | Adds the four testers to your local database. |
| `npm run db:generate` | Writes a migration after you change `api/src/db/schema.ts`. |
| `npm run build:api` | Packs the API and the site into `dist-api/`, which is what runs on AWS. |
| `npm run release` | Puts everything live on AWS. Needs the packages in `infra/`; see `infra/README.md`. |
| `npm run check:links` | Opens every link in the question bank, trackers, resources and competitions. |
| `npm run verify:problems` | Runs every coding problem's solutions through the judge. |
| `npm run verify:sql` | The same for the SQL problems. |

## What isn't in Git

| Missing | Why | How to get it |
| --- | --- | --- |
| `Blue_Book/` | The placement cell's PDFs, which must not leave the institute. This repo is public. | Ask Madhav. You don't need them: the entries are already in `api/data/bluebook/`. |
| `.env.local` | Settings for one laptop. | `npm run setup` creates it from `.env.example`. |
| `.data/` | Your local database. | `npm run dev` creates it. |
| `node_modules/`, `dist/`, `dist-api/` | Installed or built. | `npm run setup`, `npm run build:api` |

The six sketches in `notes/` are stored with Git LFS, and the site doesn't use them. To see them, install
[Git LFS](https://git-lfs.com) and run `git lfs install --local && git lfs pull`.

## Read next

| File | For |
| --- | --- |
| [CLAUDE.md](CLAUDE.md) | The rules everyone follows, people and Claude. |
| [docs/team/](docs/team/) | Your own task list. |
| [docs/BETA-PLAN.md](docs/BETA-PLAN.md) | What is in the beta, the dates, and who owns what. |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the code fits together and where to change things. |
| [docs/API.md](docs/API.md) | Every route. |
| [docs/AUTHORING-PROBLEMS.md](docs/AUTHORING-PROBLEMS.md) | How to add a coding problem or a mock paper question. |
