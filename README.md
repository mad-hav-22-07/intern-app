# Internship Preparation Drive

A prep site for IIT Madras students going into internship season: coding, SQL and mock exams, study
trackers, how companies hired in past seasons, competitions, a forum and friends. The beta is for
laptops and is due on 31 December 2026.

## Run it

You need Node.js 22 or newer (24 is best) and Git.

```bash
git clone https://github.com/mad-hav-22-07/intern-app.git
cd intern-app
npm run setup
npm run dev
```

On Windows, run these in Git Bash. The site is on http://localhost:5173. Sign in with any roll number;
there is no password on your laptop. The API and its database run beside the site, so nothing else needs
installing or connecting.

Before you open a pull request into `beta`, run `npm run check`. It type-checks, tests and builds.

## Read next

- [CLAUDE.md](CLAUDE.md): how we work, where things live, and the rules for security, AWS, writing and code.
- [docs/BETA-PLAN.md](docs/BETA-PLAN.md): what is in the beta, how it runs, the dates and who owns what.
- [docs/API.md](docs/API.md): every API route.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): the pages, the coding judge and the theme.
- [docs/AUTHORING-PROBLEMS.md](docs/AUTHORING-PROBLEMS.md): how to add a coding problem.

## Not in Git

- **The Blue Book PDFs.** They belong to the placement cell and must not leave the institute, and this
  repository is public. The site doesn't need them: the entries are in `api/data/bluebook/`.
- **`.env.local`.** `npm run setup` copies it from `.env.example`. Every setting in it can stay empty.

The first design sketches in `notes/` are stored with Git LFS, and the site runs without them. To see them,
[install Git LFS](https://git-lfs.com) and run `git lfs install --local && git lfs pull`.
