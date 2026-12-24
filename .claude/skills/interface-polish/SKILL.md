---
name: interface-polish
description: Use when building or restyling anything a student sees in src/pages or src/components, or when a screen looks generic, uneven or jumpy. Covers layout, cards, lists, stats, headings, spacing, icons, hover and press feedback, saving states, menus and motion. Not for API, database, problem-content or test-only work.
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
- Elevation is `shadow-card` at rest, `shadow-raised` on hover, `shadow-float` for menus and dialogs.
- No thick coloured stripe down the edge of a card. Mark status with a `Badge`.

**Structure**
- A list of things is rows (`divide-y divide-line` inside one `Card`) or a table. No trio of cards
  that each hold an icon, a title and a blurb. No card inside a card.
- A stat is a label, a number and what it compares with: "Solved, 14, 3 more than last week". No icon.
  If there is nothing real to compare with, leave the comparison out.
- Number items only when the order matters.
- Leave the optional `icon` off `PageHeader`, `CardHead` and `EmptyState` unless it helps someone find
  the thing.

**Text**
- No small label above a heading, and no uppercase or wide-tracked text.
- Headings name what is on the page. Never "Welcome back".
- Errors never start with "Oops".

**Spacing**
- Use the Tailwind scale (`mt-3`, `gap-4`), never `mt-[13px]`. If something looks 1px off, find out why.
- Related things sit closer together than unrelated ones. Equal gaps everywhere read as a template.

**Motion**
- Name what changes: `transition-colors`, `transition-transform`. Never `transition-all`.
- No bounce, no looping pulse, no fade-up on each section. `Shell.tsx` already fades the page in on
  every route change, so anything more plays twice.

Some existing code, and the motion list in `docs/ARCHITECTURE.md`, predates these rules:
`SectionTitle` is uppercase, `Button`, `Tabs` and `Field` use `transition-all`, `anim-pop` overshoots,
and a few lists use `stagger`. Keep using the shared components, but don't copy those classes into new
code. Fix them once in `src/components/ui/`, as a separate change, after checking who owns the file in
`docs/team/`.

## Principles

1. **Follow the action through every state.** Try hover, focus, press and release. Check disabled,
   saving, failed and done. A control that appears on hover must also appear on keyboard focus.
2. **Keep the target still.** Watch the neighbours when a label, count or icon changes. A button keeps
   its width while saving. Focus stays on the same control when its contents change.
3. **Decide whether to animate.** Repeat the action quickly. If you wait for the interface to catch up,
   remove the animation. Anything done many times a day is instant.
4. **Show where things came from.** A menu opens from its trigger. Keep exits short, and never delay
   closing to finish a fade.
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
| [feedback-and-motion.md](feedback-and-motion.md) | Buttons that save, copy or load; hover and press; menus and dialogs; any transition |
| [layout-details.md](layout-details.md) | Nested corners, truncated names, timers and counts, headings that wrap badly, icon size |

## Common mistakes

| Tempting fix | Check first |
| --- | --- |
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
