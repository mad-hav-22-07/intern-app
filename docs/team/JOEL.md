# Joel

You own competitions, the question bank, the mock paper questions, resources, and how the site looks and
feels. A first version of each one works. Your job is to check it, try to break it, and make it better.

Paste this into Claude to start a task:

> I'm Joel. Read docs/team/JOEL.md and do the first unticked task. Explain each step in plain words
> before you write code.

**Your files:** `api/src/modules/competitions`, `api/data/competitions.json`, `api/data/questions`,
`shared/contracts/competitions.ts`, `src/pages/Competitions.tsx`, `src/pages/QuestionBank.tsx`,
`src/pages/Home.tsx`, `src/pages/Material.tsx`, `src/hooks/useContests.ts`, `src/lib/contests.ts`, `src/data/questionBank.ts`,
`src/data/bank*.ts`, `src/data/*Tracks.ts`, `src/data/roles.ts`, `src/components/admin`,
`src/components/ui`, `src/components/layout`.

**Ask Madhav before changing:** `api/src/db/schema.ts`, `api/src/auth.ts`, `src/context/`.

**Skills:** Claude has five in `.claude/skills`. Try "use the ui-review skill on the Competitions page"; the
others are `break-ui`, `interface-polish`, `secure-coding` and `drizzle-postgres`.

## Tasks

- [ ] **Set up.** Run `npm run setup`, then `npm run dev`. Open every page in the sidebar once and note
      anything that looks wrong. Done when: the list is in a GitHub issue.
- [ ] **Mechanical and verbal questions.** No person has checked these yet: 95 in
      `api/data/questions/mechanical.json` and 70 in `verbal.json`. On 28 December Claude solved each one
      without seeing the answer and agreed with all of them, which is not the same as a person checking. Work each one out before you look at
      `answer`. Get someone from Mechanical to do that file with you. The rules are in
      `docs/AUTHORING-PROBLEMS.md`. Keep at least 20 mechanical and 10 verbal, or their papers disappear.
      Done when: a person has checked every answer and explanation, and the wrong ones are fixed or gone.
- [ ] **Competitions.** There are 78 in `api/data/competitions.json`, checked by Claude on their official pages on
      28 December. Every listing must be real, with its
      official link and the right date. Done when: you have opened every link and checked every date
      yourself.
- [ ] **Competitions page and Admin.** Make yourself an admin (the README says how). Add, edit and remove a
      listing, then put one in your calendar and open the downloaded `.ics` file in a calendar app.
      Done when: the times are right in both places, and our listings still show when you block
      codeforces.com and competeapi.vercel.app in the browser's Network tab.
- [x] **Question bank.** Done when: a student can find a medium quant question in under ten seconds, and
      ticking it is remembered after a refresh.
- [ ] **Links and resources.** Run `npm run check:links`. Some sites, such as LeetCode, refuse scripts, so it
      lists links for you to open by hand. On 28 December nothing was found dead, but no one has opened the
      LeetCode, Medium and Codeforces links. Done when: every role has material, every link opens, and nothing
      is a placeholder.
- [ ] **Look and feel.** Check every page at 360, 1280 and 1920 px, with long names and with empty lists. On
      28 December this was done in Chrome. What is left is a real phone, Safari and Firefox.
      Done when: nothing overlaps, jumps or looks unfinished.
- [x] **Keyboard.** Done when: you can sign in, solve a problem and post on the forum without a mouse.
- [ ] **30 December: check every competition's date again.** Organisers move deadlines. Also see whether
      Greenko's form asks for ₹299: its page says both free and paid. Fix the live site
      from the Admin page, and `competitions.json` too, so both agree.
      Done when: every listing on the live site matches its official page that day.
