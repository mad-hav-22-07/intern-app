# The tour

It answers "what is here, and where do I start?" in under a minute. It doesn't teach each page. If a
page needs explaining, fix the page first.

## Why people skip tours

They came to do something else, and they can't remember directions for a page they haven't opened. In one
vendor's figures for 256 tours, the middle tour of 3 to 5 steps was finished by 38% of the people who
started it, and of 9 or more steps by 8%. Tours people chose to start did far better than ones that
opened by themselves (69% against 23%), partly because those people were already interested.

## Shape

- **It opens by itself once,** on the first visit to Home with a role. The owner asked for this. "Skip" is on
  every step, and it never opens over another page, a paper or a dialog.
- **Eight steps at most, in sidebar order,** two related pages to a step. Twelve pages don't need twelve steps:
  `/guide` lists each of them for looking up later.
- **Point at the real thing.** Outline the actual group in the sidebar and put the text beside it. No slides,
  pictures of the site or separate tutorial page. Stay on one page, so nobody loses their place.
- **Say what they can do there, in one or two sentences.** "Finish a mock paper, then open it in My attempts
  to see where you lost marks", not "This is the My attempts page".
- **Skip the obvious.** Nobody needs to be shown search, the log out button or how a list works.
- **End with a way back in.** The last step links to `/guide` and closes to today's question on Home. No
  "You're all set".

## Controls

- Every step shows "2 of 8", Back, Next and Skip. Skip is never hidden, small or delayed. The arrow keys work.
- Escape closes it. Closing part way counts as seen: it never comes back by itself.
- "Take the tour" in the account area starts it again from step 1 at any time.
- Remember it per student, in a browser key under `ipd.` that includes who they are. Two people can share a
  laptop.

## Behaviour

- Each step is a dialog with a name, as in `Modal`. Focus moves into it, and returns on close to whatever
  started the tour. The step text is read out when it changes.
- If a step's target isn't on the page, leave the step out and correct the count.
- The box stays inside the window at 1280 by 640 px, where the sidebar hides some of its parts, and on a phone at 360 by
  740 px and on its side.
- On a phone the sidebar is behind "Menu". The tour opens the menu, points at the same links, and closes it at the end.
- Nothing slides between steps. The outline and the text change at once.
- Use the accent token for the outline and `--scrim` if the rest is dimmed. No glow, no pulsing dot.

## The rest belongs on the pages

- An empty state says what will appear there and links to the action that fills it. This teaches at the
  moment it is useful, and people who skipped the tour still see it.
- A control that isn't clear gets better words, not a hint bubble.

## Check it

1. Sign in as a new student and press "Skip". Reload: it must not return.
2. Take it with the keyboard only. Close it at step 3, then start it again from the account area.
3. Ask someone who hasn't seen the site to take it, then to find an old mock paper. If they can't, change
   the step or the sidebar name.

Sources, for ideas and not text: https://www.nngroup.com/articles/onboarding-tutorials/,
https://www.nngroup.com/articles/empty-state-interface-design/,
https://produktly.com/research/saas-onboarding-benchmarks-2026 (sells tour software; its figures don't
prove cause), https://eui.elastic.co/docs/components/display/tour/ and the onboarding page of
https://github.com/pbakaus/impeccable at 58fa66e.
