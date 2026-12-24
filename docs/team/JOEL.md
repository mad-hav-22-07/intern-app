# Joel

You own competitions, the question bank, resources, and how the site looks and feels.

Paste this into Claude to start a task:

> I'm Joel. Read docs/team/JOEL.md and do the first unticked task. Explain each step in plain words
> before you write code.

**Your files:** `api/src/modules/competitions`, `shared/contracts/competitions.ts`,
`src/pages/Competitions.tsx`, `src/pages/QuestionBank.tsx`, `src/pages/Dashboard.tsx`,
`src/data/questionBank.ts`, `src/data/roles.ts`, `src/components/ui`, `src/components/layout`.

**Ask Madhav before changing:** `api/src/db/schema.ts`, `api/src/auth.ts`, `src/context/`.

## Tasks

- [ ] **Set up.** Run `npm run setup`, then `npm run dev`. Open every page in the sidebar once and note
      anything that looks wrong. Done when: the list is in a GitHub issue.
- [ ] **Competitions.** Every listing must be real, with its official link and the right date.
      Done when: you have opened every link and checked every date yourself.
- [ ] **Question bank.** Done when: a student can find a medium quant question in under ten seconds, and
      ticking it is remembered after a refresh.
- [ ] **Resources.** Done when: every role has material, every link opens, and nothing is a placeholder.
- [ ] **Look and feel.** Check every page at 1280 and 1920 px, with long names and with empty lists.
      Done when: nothing overlaps, jumps or looks unfinished.
- [ ] **Keyboard.** Done when: you can sign in, solve a problem and post on the forum without a mouse.
