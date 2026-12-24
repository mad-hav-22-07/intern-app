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

- [ ] **Put `beta` on GitHub.** Yadhu and Joel branch from it, and so far it is only on this laptop. Merge
      the finished work into it first, then `git push -u origin beta`.
      Done when: `git ls-remote --heads origin beta` prints a line.
- [ ] **AWS access.** Other projects run in this account, so root is used once: to create an admin user
      called `internapp-admin` with MFA. Then sign out of root. Don't change root's own password or MFA
      without asking the account's owner, because it could lock other people out.
      Done when: `aws sts get-caller-identity` ends in `user/internapp-admin`, not `root`.
- [ ] **Claude review on pull requests.** Run `/install-github-app` in Claude Code and choose your Claude
      subscription. It reviews each pull request once; comment `@claude` for another look.
      Done when: a test pull request gets a review comment.
- [ ] **Lock `main` and `beta`.** On GitHub, require a pull request, the `check` job and one approval.
      Done when: a direct push to `beta` is refused.
- [ ] **Infrastructure.** Describe the site, API, database and sign-in with AWS CDK in `infra/`. What the
      code expects is listed under "Settings" below. The API waits up to 35 seconds for a sleeping
      database, so give Lambda and whatever sits in front of it at least 40. API Gateway's HTTP API stops
      at 30.
      Done when: the live `/api/health` returns `{"ok":true}`, and opening `/forum` directly shows our
      sign-in page, not an error from AWS.
- [ ] **Sign-in with Cognito.** Only `@smail.iitm.ac.in` addresses, with email confirmation. Use the exact
      settings below. It can only be tested on the live site, because the API on a laptop accepts nothing
      but the laptop sign-in.
      Done when: a student can sign up, sign in on a second laptop, and see the same streak. Also: another
      email address is refused, and resetting a password works.
- [ ] **Fill the live database at every deploy.** Before each new API goes out, run `npm run db:live` with
      the three `DB_` values from `.env.example`. It creates or updates the tables and loads our
      competitions. The Blue Book loads itself the first time someone asks it something.
      Done when: a deploy runs it, and running it twice changes nothing.
- [ ] **Make yourself an admin on the live site.** Sign in there once, so your row exists. Then run
      `npm run make-admin -- <your roll> --live` with the same three `DB_` values.
      Done when: it says you are an admin, and Admin is in the sidebar after a refresh.
- [ ] **Blue Book answers.** Turn on Claude in Bedrock and set `BEDROCK_REGION`.
      Done when: ten real questions get right answers with sources, and one it can't answer says so.
- [ ] **Deployments.** A merge to `beta` updates the test site. `main` goes live after you approve.
      Done when: a small text change merged to `beta` shows on the test site without you doing anything.
- [ ] **Try the live site when it has been asleep.** Leave it for an hour, then open it and sign in.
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

Sign-in by email and the required details can't be changed once the pool exists, so get those right first.

| Setting | Value | Why |
| --- | --- | --- |
| Sign in with | Email only, as the username | The site sends the email as the username. |
| Required details | `email` and `name` | The sign-up form sends both. |
| Sign-up | Students can create their own account | |
| Confirming an email | A code, not a link | The form asks for a 6-digit code. |
| Password | At least 10 characters, with a number. No rule about capitals, small letters or symbols | Stricter rules would refuse passwords the form says are fine. |
| MFA | Off | The site has no screen for it. |
| Forgotten password | By email only | |
| Pre sign-up trigger | A Lambda that throws an error unless the email matches `^[a-z]{2}\d{2}[a-z]\d{3}@smail\.iitm\.ac\.in$`, and never confirms anyone by itself | The form's own check can be skipped. |

Cognito's built-in email sends 50 messages a day for the whole AWS account, other projects included. That
is enough for ten testers. More than that needs Amazon SES.

### Cognito app client

| Setting | Value | Why |
| --- | --- | --- |
| Client secret | None | Everything in the browser is public. |
| Sign-in flows | `ALLOW_USER_PASSWORD_AUTH` and `ALLOW_REFRESH_TOKEN_AUTH` | The two `src/lib/cognito.ts` uses. |
| Refresh token rotation | Off | Staying signed in stops working with it on. |
| Token revocation | On | Logging out uses it. |
| Prevent user existence errors | On | So nobody can find out who has an account. |

### What each part needs

| Where | Settings |
| --- | --- |
| The site, when it is built | `VITE_COGNITO_REGION` (`ap-south-1`) and `VITE_COGNITO_CLIENT_ID`. Changing them means building again. |
| The API on Lambda | `COGNITO_USER_POOL_ID`, `COGNITO_CLIENT_ID`, `DB_NAME`, `DB_CLUSTER_ARN` and `DB_SECRET_ARN`. It won't start without all five. |
| The API, for Blue Book answers | `BEDROCK_REGION`, and `BEDROCK_MODEL` only to change the model |

- `npm run build` makes the site in `dist/`. `npm run build:api` makes `dist-api/lambda.mjs`, for Node.js 24.
- The site calls `/api` on its own address, so CloudFront must send `/api/*` to Lambda. Every other
  address that isn't a file must return `index.html`, but an error from `/api` must stay an error.
- The database needs its Data API turned on.
- A sleeping database takes 15 to 30 seconds to wake. Let Lambda and CloudFront wait 40 seconds, as the site
  does.
