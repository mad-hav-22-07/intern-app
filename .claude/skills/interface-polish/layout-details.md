# Layout details

## Nested corners

When two rounded surfaces share an even inset:

```
outer radius = inner radius + padding + outer border width
```

`Tabs` does this: `rounded-lg` buttons (6px) and `p-0.5` (2px) in a `rounded-xl` bar (8px). The same
radius on both looks pinched. `src/index.css` sets the radii, and they are smaller than Tailwind's own.
Past about 24px of padding, treat them as separate surfaces and choose each radius on its own.

## Truncate the right element

A flex item refuses to shrink even when the label inside it has an ellipsis. Put `min-w-0 flex-1` on
the text column, `truncate` on the text, and `shrink-0` on the action. `Button` already has it.

```tsx
<div className="flex items-center gap-3">
  <div className="min-w-0 flex-1">
    <p className="truncate text-sm font-medium">{name}</p>
  </div>
  <Button size="sm">Accept</Button>
</div>
```

If people need the end of the text to tell two items apart, let it wrap. Make the full value available
without relying on hover.

## Wrapping

| Symptom | Try |
| --- | --- |
| A short heading leaves one word on its own | `text-balance` |
| A short description has an awkward last line | `text-pretty` |
| A long URL widens the card | `wrap-anywhere` |

Leave long text to wrap normally. Never fix a line break with `<br />`: it only works at one width.

## Changing numbers

Use `tabular-nums` on timers, counts and number columns, on that element only. Right-align number
columns. Equal digit widths don't keep `9:59` and `10:00` the same width, so reserve the widest format:

```tsx
<span className="inline-grid justify-items-end tabular-nums">
  <span aria-hidden="true" className="invisible [grid-area:1/1]">00:00</span>
  <span className="[grid-area:1/1]">{time}</span>
</span>
```

## Icons

- `size-3.5` beside `text-xs`, `size-4` beside `text-sm`. Keep Lucide's own stroke width, and compare
  icons that sit together at the same size.
- Icons take their colour from the text (`currentColor`), so change state with the text colour.
- An icon keeps its size and position when its state changes.
- Centre the box first. If a triangle such as `Play` still looks off inside a round button, nudge it
  1px towards its point and leave the button alone.
