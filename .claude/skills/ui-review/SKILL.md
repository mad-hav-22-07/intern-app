---
name: ui-review
description: Reviews changed React files in src/ for accessibility, keyboard focus, forms, long content and the loading, empty, error and full states, and reports file:line findings. Use when asked to review or check a page's interface, accessibility or keyboard use, or before opening a pull request that changes .tsx files in src/pages or src/components. Not for API code, docs, or choosing a new look.
---

# UI review

Read the changed files, check them against the rules below, and report what you find. Don't fix
anything until the user asks.

## Which files

- If the user named files, review those. Otherwise take the `.tsx` files from
  `git diff --name-only beta... -- src` and `git status --short src`. If there are none, ask which page.
- Read each file in full, with the `src/components/` parts it uses and the hook that loads its data.
  Most missing states sit between the two.
- Report problems the change adds or touches. Put older ones in the same file under "Already there".
- A fault in a shared component is one finding against that component, not one per page.

## Rules

### Names and structure

- Icon-only buttons and links need `aria-label`.
- `<button>` for actions, `<Link>` for navigation so Cmd/Ctrl+click works. Never a clickable `<div>`
  or `<span>`, and never `onClick` navigation where a link would do.
- No `<Link>` around a `<Button>`: it is invalid HTML and gives one action two Tab stops. Use
  `<Link className={buttonClass('primary')}>`, from `src/components/ui/Button.tsx`.
- Semantic HTML before ARIA. A role is a promise: `role="tab"` needs arrow keys, and `role="dialog"`
  needs a name, focus moved inside, and focus returned on close. `Tabs` and `Modal` do this already.
- One `h1` per page, normally from `PageHeader`. Heading levels don't skip.
- Images need `alt` (`alt=""` if decorative), `width` and `height`. Company logos use `CompanyLogo`.
- Colour is never the only signal: an online dot or a red row also needs text or a label.
- `text-muted` passes contrast (5.7:1 on white, 4.5 needed), but `text-muted/80` and lighter fail.

### Focus

- Everything clickable can be reached with Tab and used with Enter or Space, in reading order.
- `outline-none` needs a visible replacement on the element, or `focus-within:` on its wrapper.
- Controls that appear on hover also appear on `focus-visible` or `focus-within`.
- A laptop has no top bar and a phone has one, so a sticky heading uses `top-(--bar)`. With `top-16`, rows show above it.
- After an action removes the focused element (delete, close, next question), focus goes somewhere sensible.
- `autoFocus` only on the single main input of a page or modal.

### Forms

- Every control has a name. `Label` in `src/components/ui/Field.tsx` isn't tied to its input, so the
  input also needs `aria-label`. A placeholder is not a label.
- `<form onSubmit>`, so Enter submits. Inside a form, every `Button` that doesn't submit needs `type="button"`.
- Correct `type` and `autoComplete`: `username` on the sign-in email, `name`, `current-password`,
  `new-password`; `off` on search and other fields. `spellCheck={false}` on emails, roll numbers and code.
- Never block paste.
- Submit stays enabled until the request starts, then is disabled and says what is happening
  ("Saving…"). A second click must not send twice.
- Errors sit next to their field, with `aria-invalid` and `aria-describedby`. On submit, focus the first one.
- A failed request keeps everything the student typed.
- Limits come from the contract in `shared/contracts/`, not a number retyped in the page.
- Long text is saved as a draft, or the student is warned before leaving.
- Deleting or ending something needs a confirmation (`Modal`, or a second click on the same button,
  as `ActionsMenu` in `src/components/forum/` does) or an undo.

### States

Find the code for each state and follow the data into it. A state you can't point to is a finding.

- **Loading:** `Skeleton` or text ending in `…`, about the size of what replaces it.
- **Empty:** `EmptyState`. "You have none yet" and "nothing matches this search" are different
  messages with different next steps.
- **Error:** what happened, plus a retry that calls the request again. A failed load must not also
  show the empty state: check that the `EmptyState` branch excludes `error`.
- **Full:** reloading or changing a filter keeps the old rows until the new ones arrive.
- Messages that appear without a page change need `role="status"`, or `role="alert"` for errors.

### Long content

- Assume the longest value the contract allows (a name is 80 characters, a forum title 200), an
  unbroken string with no spaces, and 200 rows.
- Text containers have `truncate`, `line-clamp-*`, `break-words` or `wrap-anywhere`. Flex and grid
  children that hold text need `min-w-0`; icons, avatars and buttons beside them need `shrink-0`.
- Truncated text that matters can be read in full somewhere.
- Null and empty fields leave no gap, stray `·`, "null" or "undefined".
- Counts work for 0, 1 and many ("1 post", "2 posts").
- Numbers that line up or change use `tabular-nums`. Dates use `timeAgo` from `src/lib/time.ts` or
  `toLocaleDateString('en-IN', …)`, never a hand-built string.
- Filters and search that a student would share or expect Back to undo live in the URL, as in
  `src/pages/Forum.tsx`.

## Phones

- Something a student can only find or do with the mouse over it.
- A small link or a control of its own making without `tap`, `min-h-11` or a shared part. Buttons and fields have theirs.
- `sticky top-0` instead of `top-(--bar)`, and something fixed at the bottom that ignores `--safe-bottom` or `--keyboard`.
- A `grid-cols-*` for a laptop with no `max-lg:` beside it, and text that says "sidebar" or "laptop" on both.

## Dark mode

- `bg-white`, `text-black`, a hex value or a `dark:` class in a component. The tokens in `src/index.css` change with the theme.
- A token used against its name, such as `text-surface` on a coloured button: it is white in light and nearly black in dark.

## Don't flag

- Missing focus rings on ordinary buttons and links: `src/index.css` sets `:focus-visible` for all.
- Missing reduced-motion variants for CSS animations: `src/index.css` turns them off. Motion started
  from JavaScript, such as `scrollIntoView({ behavior: 'smooth' })`, does need its own check.
- Lucide icons beside text without `aria-hidden`.

## Output

Group by file, worst first. One line each: what a student would hit, then the fix, in plain words.

```text
## <file>
<file>:<line> - search box has no name for a screen reader → add aria-label="Search friends"
<file>:<line> - a failed load also says "Nothing here yet" → show EmptyState only when there is no error

## <file>
No problems found

## Already there
<file>:<line> - ...

## Check in the browser
- Tab from the search box to the first row and press Enter. The thread should open.
```

Check every line number against the file before reporting it. Under "Check in the browser", list only
what the code can't prove, such as focus order or wrapping at 360 and 1280 px, with the exact steps. No
preamble, no praise, and no finding you can't tie to a line.

Adapted from https://github.com/vercel-labs/web-interface-guidelines at 434b7f9, MIT.
