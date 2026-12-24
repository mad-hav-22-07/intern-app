# Yadhu

You own the forum, profiles and friends. A first version of each one works. Your job is to check it, try to
break it, and make it better.

Paste this into Claude to start a task:

> I'm Yadhu. Read docs/team/YADHU.md and do the first unticked task. Explain each step in plain words
> before you write code.

**Your files:** `api/src/modules/forum`, `api/src/modules/friends`, `shared/contracts/forum.ts`,
`shared/contracts/friends.ts`, `src/pages/Forum.tsx`, `src/pages/ForumThread.tsx`, `src/pages/Friends.tsx`,
`src/pages/Profile.tsx`, `src/hooks/useForum.ts`, `src/lib/forumApi.ts`, `src/components/forum`,
`src/components/friends`, `src/components/account/ProfileForm.tsx`.

**Ask Madhav before changing:** `api/src/db/schema.ts`, `api/src/auth.ts`, `src/context/`,
`src/components/ui/`.

**Skills:** Claude has five in `.claude/skills`. Try "use the break-ui skill on the Friends page"; the
others are `ui-review`, `interface-polish`, `secure-coding` and `drizzle-postgres`.

To be two students at once, sign in with a second roll number in a private window.

## Tasks

- [ ] **Set up.** Run `npm run setup`, then `npm run dev`. Sign in, write a post, and find the code that
      saved it. `docs/ARCHITECTURE.md` follows one click all the way.
      Done when: you can explain what happens between the click and the database.
- [ ] **Forum.** Use it as two different students. Post, reply, vote, edit, delete, accept an answer,
      report, search. Done when: each works, and neither student can edit the other's posts.
- [ ] **Reported posts.** Make yourself an admin (the README says how), then report a post and a comment as
      someone else. On the Admin page, keep one and delete the other.
      Done when: both leave the list, and a student who isn't an admin can't open it.
- [ ] **Anonymous posts.** Post and comment anonymously. As the other student, and then as an admin, look at
      every `/api/forum` reply in the browser's Network tab.
      Done when: your name and roll number appear nowhere in them.
- [ ] **Break the forum.** Try a 200-character title, an 8,000-character post, a long word with no spaces,
      200 posts, replies ten deep, and the API switched off.
      Done when: nothing overlaps or gets lost, and every error says what to do next.
- [ ] **Profiles.** Done when: every edit survives a refresh, a bad value shows a clear message, and an
      80-character name fits everywhere it appears.
- [ ] **Friends.** Send, accept, ignore and cancel requests, unfriend someone, and check the leaderboard.
      Done when: the numbers match what each student really did.
- [ ] **Challenges.** Take a multiple-choice paper and a coding round, each as two students. Also let one
      expire, and turn the wifi off just before you submit.
      Done when: both get the same questions, each sees the other's score only after both have finished, and
      no finished paper is lost. This is the first thing we cut if time runs short.
- [ ] **Watch someone use it.** Give a batchmate the forum and friends for ten minutes and don't help.
      Done when: you have fixed the first thing that confused them.
