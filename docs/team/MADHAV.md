# Madhav

You own AWS, the database, sign-in, progress and streaks, the Blue Book, deployments and the final
review of every pull request. You can also take any task from `YADHU.md` or `JOEL.md`.

A first version of every feature works on a laptop. Nothing runs on AWS yet, so Cognito, Aurora and Claude
have never been tried for real.

Paste this into Claude to start a task:

> I'm Madhav. Read docs/team/MADHAV.md and do the first unticked task. Explain each step in plain words
> before you write code.

**Skills:** Claude has five in `.claude/skills`: `secure-coding`, `drizzle-postgres`, `break-ui`,
`ui-review` and `interface-polish`. Ask for one by name.

## Tasks

- [x] **Put `beta` on GitHub.** Yadhu and Joel branch from it.
      Done when: `git ls-remote --heads origin beta` prints a line.
- [x] **AWS access.** Other projects run in this account, so all our work uses `internapp-admin`, which has
      MFA. Root's MFA belongs to someone else: stay signed in as root in one browser window, use a private
      window for `internapp-admin`, and don't change root's password or MFA.
      Done when: `AWS_PROFILE=internapp aws sts get-caller-identity` ends in `user/internapp-admin`, not `root`.
- [ ] **Claude review on pull requests.** Run `/install-github-app` in Claude Code and choose your Claude
      subscription. It reviews each pull request once; comment `@claude` for another look.
      Done when: a test pull request gets a review comment.
- [ ] **Lock `main` and `beta`.** On GitHub, require a pull request, the `check` job and one approval.
      Done when: a direct push to `beta` is refused.
- [ ] **Infrastructure.** `infra/` describes the site, API, database and sign-in, and has only been tested on
      a laptop. Follow "First time" in `infra/README.md`, which also says what it costs. After that,
      `npm run release -- --plan` shows what would change and `npm run release -- --yes` puts it live.
      Done when: the live `/api/health` returns `{"ok":true}`, and opening `/forum` directly shows our
      sign-in page, not an error from AWS.
- [ ] **Sign-in with Cognito.** Only `@smail.iitm.ac.in` addresses, with email confirmation. Use the exact
      settings below. It can only be tested on the live site, because the API on a laptop accepts nothing
      but the laptop sign-in.
      Done when: a student can sign up, sign in on a second laptop, and see the same streak. Also: another
      email address is refused, and resetting a password works.
- [ ] **Fill the live database at every deploy.** `npm run release` runs `npm run db:live` before the new API goes
      out. It creates or updates the tables and loads our competitions. The Blue Book loads itself the first time
      someone asks it something.
      Done when: a release has run it, and running it twice changes nothing.
- [ ] **Make yourself an admin on the live site.** Sign in there once, so your row exists. Then follow
      step 11 of "First time" in `infra/README.md`.
      Done when: it says you are an admin, and Admin is in the sidebar after a refresh.
- [ ] **The assistant, feedback on cases and the interviewer.** Make one Claude key and paste it into its secret on
      AWS, as "The Claude key" in `infra/README.md` says. It is paid from your own Claude account and needs no
      release.
      Done when: `npm run try:assistant` and `npm run try:feedback` give right answers, and on the live site the chat
      answers as it writes and a case gets feedback. Mock interviews are closed for now. Once they are open again, an
      interview gets a review.
- [ ] **Deployments.** A merge to `beta` updates the test site. `main` goes live after you approve.
      Done when: a small text change merged to `beta` shows on the test site without you doing anything.
- [ ] **Try the live site when it has been asleep.** Close every tab of it, leave it for an hour, then open it and sign in.
      Done when: the page says it is loading and then loads, with no error on the way.
- [ ] **Security check.** Run `/security-review`, then try to read a second account's data from the first.
      Done when: every try is refused, and anything the review found is fixed or written down.
- [ ] **Ask seniors.** For things we couldn't find or couldn't be sure of:
      - The SRCC Case Compendium and the IIM casebooks.
      - Permission from Case Club, IIT Madras to link its 2025-26 casebooks directly.
      - Past problem statements and winning decks from the HUL and ITC competitions.
      - How the Optiver and IMC group rounds and the Amex interactive case work.
      - Which list people mean by "math mania", and which by "Ultimate DSA sheet".
      - Interview experience in civil, aerospace and metallurgy. The Blue Book has none.
      - Naval architecture and biotechnology intern experience, which no source covers.
      - Ask the Placement and Internship Office whether the two IIT Madras 2026-27 internship guides may be
        linked, because they carry a notice against sharing outside the institute.

      Done when: each one is on the site, or crossed off here with the reason.

## Settings

### Cognito user pool, in `ap-south-1`

`infra/data-stack.ts` makes the pool with these. The first two can't be changed once it exists.

| Setting | Value | Why |
| --- | --- | --- |
| Sign in with | A username, with the email as an alias | Sign-up uses a random username, so it never says an address has an account, and nobody can start one for another student with a password they know. |
| Capital letters | Ignored in usernames and emails | |
| Required details | None | The name is added after the code. The trigger below refuses a sign-up without an email. |
| Sign-up | Students can create their own account | |
| Confirming an email | A code, not a link | The form asks for a 6-digit code. |
| Password | At least 10 characters, with a number. No rule about capitals, small letters or symbols | Stricter rules would refuse passwords the form says are fine. |
| MFA | Off | The site has no screen for it. |
| Changing an email | The old one counts until the new one's code is entered | So nobody can put another student's address on their account. |
| Forgotten password | By email only | |
| Plan | Lite | Free for 10,000 students a month. |
| Pre sign-up trigger | A Lambda that throws an error unless the email matches `^[a-z]{2}\d{2}[a-z]\d{3}@smail\.iitm\.ac\.in$`, on the sixth sign-up for one address within an hour, or once 30 accounts have been started that day. It never confirms anyone by itself | The form's own check can be skipped. Without the first limit a script could guess codes, and without the second it could start thousands of accounts. |

Cognito's built-in email sends 50 messages a day for the whole AWS account. If another project there uses it too,
our sign-ups and theirs share the 50. That is enough for 20 testers. More needs Amazon SES, and a higher
`SIGN_UPS_PER_DAY` in `infra/settings.ts`.

### Cognito app client

| Setting | Value | Why |
| --- | --- | --- |
| Client secret | None | Everything in the browser is public. |
| Sign-in flows | `ALLOW_USER_PASSWORD_AUTH` and `ALLOW_REFRESH_TOKEN_AUTH` | The two `src/lib/cognito.ts` uses. |
| Refresh token rotation | Off | Staying signed in stops working with it on. |
| Sign-in length (refresh token) | 12 hours | Students then enter their password again. Using the site doesn’t make it longer. |
| Token revocation | On | Logging out uses it. |
| Prevent user existence errors | On | So nobody can find out who has an account. |
| The site can read | `email`, `email_verified` and `name` | |
| The site can write | `email` and `name` | Sign-up has to send the email. The API knows a student by an id that nobody can write, so a changed email never opens another account. |

### What each part needs

`npm run release` fills all of these in from the stacks.

| Where | Settings |
| --- | --- |
| The site | Nothing. `scripts/build-site.mts` sets the region, and the function puts `COGNITO_CLIENT_ID` in the page. |
| The API on Lambda | `COGNITO_USER_POOL_ID`, `COGNITO_CLIENT_ID`, `DB_NAME`, `DB_CLUSTER_ARN` and `DB_SECRET_ARN`. It won't start without all five. |
| The API, for everything with Claude | `CLAUDE_KEY_SECRET_ARN`, which says where the Claude key is. You paste the key itself into that secret. |

- `npm run build` makes the site in `dist/`. `npm run build:api` makes `dist-api/`, for Node.js 24: the API,
  and the site in `dist-api/site`.
- The site calls `/api` on its own address, and one Lambda function answers both. Every address outside `/api`
  and `/assets` returns `index.html`, but an error from `/api` stays an error.
- The database needs its Data API turned on.
- A sleeping database takes 15 to 30 seconds to wake. The API says so at once and the site asks
  again for a minute. The API waits 35 seconds only in the middle of a request, and Lambda allows 45.
