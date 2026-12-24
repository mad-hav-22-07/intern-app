# Yadhu

You own the forum, profiles and friends.

Paste this into Claude to start a task:

> I'm Yadhu. Read docs/team/YADHU.md and do the first unticked task. Explain each step in plain words
> before you write code.

**Your files:** `api/src/modules/forum`, `api/src/modules/friends`, `shared/contracts/forum.ts`,
`shared/contracts/friends.ts`, `src/pages/Forum*.tsx`, `src/pages/Friends.tsx`, `src/pages/Profile.tsx`,
`src/components/forum`.

**Ask Madhav before changing:** `api/src/db/schema.ts`, `api/src/auth.ts`, `src/context/`,
`src/components/ui/`.

## Tasks

- [ ] **Set up.** Run `npm run setup`, then `npm run dev`. Sign in, write a post, and find the code that
      saved it. Done when: you can explain what happens between the click and the database.
- [ ] **Forum.** Use it as two different students. Post, reply, vote, edit, delete, report, search.
      Done when: each works, and neither student can edit the other's posts.
- [ ] **Anonymous posts.** Post anonymously, then look at the reply in the browser's Network tab.
      Done when: your name and roll number appear nowhere in it.
- [ ] **Profiles.** Done when: every edit survives a refresh, and a bad value shows a clear message.
- [ ] **Friends.** Send, accept, ignore and cancel requests, and check the leaderboard.
      Done when: the numbers match what each student really did.
- [ ] **Challenges.** Done when: two students can take the same paper and see the result only after both
      have finished. This is the first thing we cut if time runs short.
