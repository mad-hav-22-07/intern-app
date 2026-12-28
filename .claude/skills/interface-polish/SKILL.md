---
name: interface-polish
description: Use when building or restyling anything a student sees in src/pages or src/components, or when a screen looks generic, uneven or jumpy. Covers the page frame, roles, colour, the tour, cards, lists, stats, headings, spacing, icons, hover and press feedback, saving states, menus and motion. Not for API, database, problem-content or test-only work.
---

# Interface polish

Start with the moment that feels wrong. Open the menu near the edge of the screen. Save twice. Watch
the label next to a changing number. A detail is worth changing when you can point to what someone
sees or feels.

Make the smallest change that resolves it, then replay it in the browser. Compare with a nearby
component that already works well and reuse its classes. A different preference alone is a poor
reason to change a consistent screen.

## Nothing should look generated

**Decoration**
- No gradient text, glows, coloured shadows or background blobs.
- Cards are flat: a border and no shadow. `shadow-card` marks the selected tab, `shadow-raised` a button
  floating over a list, `shadow-float` menus, dialogs and notices.
- No thick coloured stripe down the edge of a card. Mark status in words, with a `Badge`
  only on the few rows that differ from the rest.

**Colour**
- Every colour is a token in `src/index.css`. If none fits, the design is wrong or the token belongs there.
- There are two themes, light and dark. The tokens change, the component doesn't: no `dark:`, no `white` or `black`.
  Look at every change in both. In dark, what is nearer is lighter, because a shadow barely shows.
- The accent means "you can act here" or "you are here": the main button, the line under a link, the current page.
  Not headings, icons, numbers or borders. One main button per view.
- Green means correct or solved, always with a tick or a word. Never a button, a link or navigation.
- Difficulty is a plain word in `text-muted`, in the same place in every list. No colour, badge or dots:
  a column of green, amber and red pulls the eye away from the names.
- Warning and danger are for things that need attention now, such as a deadline today or a failed save.
- None of the usual generated looks: purple gradients, cream with a serif and terracotta, black with a
  neon accent, or the same grey table on every page.

**Structure**
- Every page uses the frame in [page-frame.md](page-frame.md). Pages under Prepare show one role
  at a time.
- A list of things is a `RowGroup` or a `Table`, with no box around it. No trio of cards
  that each hold an icon, a title and a blurb. No card inside a card.
- A stat is a label, a number and what it compares with: "Solved, 14, 3 more than last week". No icon.
  If there is nothing real to compare with, leave the comparison out.
- Number items only when the order matters.

**Text**
- No small label above a heading, and no uppercase or wide-tracked text.
- Headings name what is on the page. Never "Welcome back".
- Errors never start with "Oops".

**Spacing**
- Use the Tailwind scale (`mt-3`, `gap-4`), never `mt-[13px]`. If something looks 1px off, find out why.
- Related things sit closer together than unrelated ones. Equal gaps everywhere read as a template.

**Motion**
- A motion says where something came from or that a press worked. The whole set is in
  [feedback-and-motion.md](feedback-and-motion.md#choose-the-motion): use one of those, don't invent another.
- Another page eases in once, from `Shell`. Never a section, a card or a list, and never one row after another.
- Animate `transform`, `opacity`, `clip-path` and colours, by name. Never `transition-all`, a width or a margin.
  The one height is a `<details>`, set in `src/index.css`.
- No bounce, loop, parallax or glow. The turning icon while something loads is the one exception.
- Nothing moves beside a running clock or in a code editor.

The shared components follow these rules. Some older screens still have an uppercase label or a size
like `text-[11px]`: don't copy those. Sizes, radii, shadows and the `anim-*` classes are set in
`src/index.css`. Change a shared component once, in `src/components/ui/`, as a separate change, after
checking who owns the file in `docs/team/`.

## Principles

1. **Follow the action through every state.** Try hover, focus, press and release. Check disabled,
   saving, failed and done. A control that appears on hover must also appear on keyboard focus.
2. **Keep the target still.** Watch the neighbours when a label, count or icon changes. A button keeps
   its width while saving. Focus stays on the same control when its contents change.
3. **Decide whether to animate.** Repeat the action quickly. If you wait for the interface to catch up,
   remove the animation. The change itself is instant: the tab's content is there while its mark still slides.
4. **Show where things came from.** A menu opens from its trigger, and a dialog from the button that was
   pressed. Closing is instant: never keep something on the page to finish a fade.
5. **Align what the eye sees.** Compare the gap around nested corners and the weight of an icon next
   to its label.
6. **Give each edge a job.** Borders for structure and state, shadows for elevation. Where two bordered
   rows meet, one line divides them. Never remove a focus ring without a visible replacement.
7. **Test the content that breaks the example.** Try two names that differ only at the end, and a
   number that gains a digit.
8. **Verify at real speed.** Replay the original action. Say what you could only check by reading code.

## Load when needed

| File | When |
| --- | --- |
| [page-frame.md](page-frame.md) | Adding or rearranging a page, a filter bar, a list under Prepare, or Home |
| [tour.md](tour.md) | The tour, first visits, and hints about where things are |
| [feedback-and-motion.md](feedback-and-motion.md) | Buttons that save, copy or load; hover and press; menus and dialogs; any transition |
| [layout-details.md](layout-details.md) | Nested corners, truncated names, timers and counts, headings that wrap badly, icon size |

## Common mistakes

| Tempting fix | Check first |
| --- | --- |
| Colour a word so it stands out | Would it still stand out if fewer things around it were coloured? |
| Add a card around it | Would a heading and a divider do? |
| Fill an empty area with an icon or a stat | Is the area too big, or is the empty state missing its next step? |
| Animate a sluggish menu | Is a delay already blocking the next action? |
| Increase every radius | Do the two corners actually share an inset? |
| Add `tabular-nums` to a shifting count | Does the number of digits change? |

## Reviewing a screen

This is for how a screen looks and moves. For accessibility, forms and states, use `ui-review`.

Only read, unless asked to fix. Give a table of place (`file:line`), what the student sees, and the
change. Put anything that blocks or misleads someone first. List a repeated problem once with every
place it occurs. Never fill a quota: "nothing worth changing" is a valid result. End with what you
tried in the browser and what you didn't.

Adapted from https://github.com/jakubkrehel/make-interfaces-feel-better at e692f3a, MIT.
