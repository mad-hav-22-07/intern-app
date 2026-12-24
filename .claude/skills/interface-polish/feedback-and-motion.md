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
  `PostRow` for this reason. The `Skeleton` shimmer is the only decorative loop allowed.
- During a refresh, keep the current results on screen with a small spinner, as `Forum.tsx` does.
- Try a slow, an empty and a failed response. Each should end in a different, clear state.

## Hover and press

- `Button` already presses to 0.97. Don't add a second press effect. Large rows and toolbar buttons
  only change background.
- Show row actions by default. If a dense list needs them hidden, put `group` on the row and use
  `opacity-0 group-hover:opacity-100 group-focus-within:opacity-100`. The space stays reserved, so the
  title never jumps.
- `Card hover` lifts the card. Use it only when the whole card is one link.
- Icon buttons are at least `size-8`, like the close button in `Modal`, with an `aria-label`.

## Choose the motion

| Interaction | Use |
| --- | --- |
| Keystroke, row hover, tab change | Instant, or `transition-colors` at 150ms |
| Chevron turning, press | `transition-transform` at 150ms |
| Something appearing in place, a menu | `anim-in` or `anim-fade`, once |
| Reordering, filtering, a list loading | Nothing |

- Put the transition on the resting state so releasing early reverses it.
- In Tailwind 4, `scale-*` sets the `scale` property. A custom list has to name it:
  `transition-[background-color,scale]`, without spaces.
- For a menu, set the origin to the corner nearest its trigger, such as `origin-top-left`, before
  adding any scale. Unmount a closed menu, so Tab can't reach it.
- `src/index.css` already cuts all motion under `prefers-reduced-motion`. Check that the state is still
  visible without it.
