# Feedback and motion

Follow one action from idle through pending to success or failure, then try it again. Look at the
neighbouring controls as closely as the one that changes.

## Save without moving Cancel

"Saving…" is narrower than "Save changes", so swapping the text pulls Cancel under the pointer. Stack
both labels in one grid cell. The wider one sets the width even while hidden.

```tsx
<Button type="submit" variant="primary" disabled={busy}>
  <span className="inline-grid place-items-center">
    <span className={cn('[grid-area:1/1]', busy && 'invisible')}>Save changes</span>
    <span className={cn('[grid-area:1/1]', !busy && 'invisible')}>Saving…</span>
  </span>
</Button>
```

- Disable it only while `busy`, so a double click sends one request. If a field is wrong, say so next to
  that field when they submit. A greyed-out button doesn't explain itself.
- Save from `<form onSubmit>`, so Enter works too. A `Modal` footer sits outside the form, so give the
  form an `id` and the button a matching `form`.
- The result uses the button's own word: "Post", then "Posted". Never "Submit", then "Success".
- On failure bring the button back, keep what they typed, and show the error next to it.
- Never hold a finished action open to complete an animation.

## Copy

Show "Copied" only after `navigator.clipboard.writeText` resolves. If it is refused, say so and leave
the value selectable. Clear the previous reset timer before starting another, and on unmount. Give the
icon and its checkmark the same size so nothing moves.

## Loading

- Match the placeholder to the real content's padding and line heights. `PostRowSkeleton` sits beside
  `PostRow` for this reason. `Skeleton` is a still grey block; don't make it shimmer or pulse.
- During a refresh, keep the current results on screen with a small spinner, as `Forum.tsx` does.
- Try a slow, an empty and a failed response. Each should end in a different, clear state.

## Hover and press

- On hover, buttons and rows only change colour. Nothing scales, lifts or moves.
- While it is held down, a button gives way by 1 px. That is `press`, and `buttonClass` has it. Rows, tabs and
  links in a list don't.
- Show row actions by default. If a dense list needs them hidden, put `group` on the row and use
  `opacity-0 group-hover:opacity-100 group-focus-within:opacity-100`. The space stays reserved, so the
  title never jumps.
- `Card hover` darkens the border. Use it only when the whole card is one link.
- Icon buttons are at least `size-8`, like the close button in `Modal`, with an `aria-label`.

## Choose the motion

| Interaction | Use |
| --- | --- |
| Keystroke, row hover | Instant, or `transition-colors` at 150ms |
| Chevron turning | `transition-transform` at 150ms |
| Going to another page | `anim-page`, 240ms, from `Shell`. Not the first page, not Back, not a paper |
| Another tab, topic or page chosen | Its mark slides there: `SlidingMark` and `useSlidingMark`, 200ms. The content is instant |
| An answer or a notice appearing | `anim-in` or `anim-fade`, once |
| A menu or a dialog opening | `anim-open`, 160ms, from what opened it. `Menu` and `Modal` have it |
| The phone's menu | `anim-side`, 200ms |
| Ticking a box | The tick is drawn, 200ms. `Tick` and `CheckMark` have it. Clearing it is instant |
| A problem just solved | `anim-draw` on its tick |
| Progress changing | `Progress` goes from the old value to the new one, 500ms. It doesn't fill up when a page opens |
| The score of a finished paper | `anim-grow` on its `Progress`, 500ms |
| A `<details>` in the page | Opens and closes by height, 200ms, from `index.css`. Instant in Safari and Firefox |
| A number that changes about once a day, such as the streak | `anim-in`, only when it changes while they look |
| Closing, reordering, filtering, a list loading, the theme | Nothing |

- 120 to 260ms, and up to 500ms for progress. Use `ease-settle` for what moves and `ease-out` for a fade.
- Put the transition on the resting state so releasing early reverses it.
- An animation leaves nothing behind: fill `backwards`, with no `transform` in the last frame. A `transform` on
  something around `position: fixed` moves what is fixed, such as the bar of a paper on a phone.
- Beside a clock (`role="timer"`) or an editor (`.code-input`), `press` and `useSlidingMark` do nothing by themselves.
- To check one, press it again halfway, then look at the last frame: it must be the same as without the motion.
- Unmount a closed menu, as `ActionsMenu` in `src/components/forum/` does, so Tab can't reach it.
- `src/index.css` already cuts all motion under `prefers-reduced-motion`. `element.animate()` isn't CSS, so ask
  `matchMedia` before it, as `useSlidingMark` does. Check that the state is still visible without motion.
