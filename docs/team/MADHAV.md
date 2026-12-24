# Madhav

You own AWS, the database, sign-in, progress and streaks, the Blue Book, deployments and the final
review of every pull request. You can also take any task from `YADHU.md` or `JOEL.md`.

Paste this into Claude to start a task:

> I'm Madhav. Read docs/team/MADHAV.md and do the first unticked task. Explain each step in plain words
> before you write code.

## Tasks

- [ ] **AWS access.** Other projects run in this account, so root is used once: to create an admin user
      called `internapp-admin` with MFA. Then sign out of root. Don't change root's own password or MFA
      without asking the account's owner, because it could lock other people out.
      Done when: `aws sts get-caller-identity` ends in `user/internapp-admin`, not `root`.
- [ ] **Claude review on pull requests.** Run `/install-github-app` in Claude Code and choose your Claude
      subscription. It reviews each pull request once; comment `@claude` for another look.
      Done when: a test pull request gets a review comment.
- [ ] **Lock `main` and `beta`.** On GitHub, require a pull request, the `check` job and one approval.
      Done when: a direct push to `beta` is refused.
- [ ] **Infrastructure.** Describe the site, API, database and sign-in with AWS CDK in `infra/`.
      Done when: the live `/api/health` returns `{"ok":true}`.
- [ ] **Sign-in with Cognito.** Only `@smail.iitm.ac.in` addresses, with email confirmation.
      Done when: a student can sign up, sign in on a second laptop, and see the same streak.
- [ ] **Blue Book answers.** Turn on Claude in Bedrock.
      Done when: ten real questions get right answers with sources, and one it can't answer says so.
- [ ] **Deployments.** A merge to `beta` updates the test site. `main` goes live after you approve.
- [ ] **Security check.** Run `/security-review`, then try to read a second account's data from the first.
