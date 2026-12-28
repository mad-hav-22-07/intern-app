import { useId } from 'react'
import { cn } from '@/lib/cn'
import { chooseTheme, useTheme, type Theme } from '@/lib/theme'
import { SlidingMark, useSlidingMark } from './SlidingMark'

const CHOICES: [Theme, string][] = [
  ['light', 'Light'],
  ['dark', 'Dark'],
  ['device', 'Device'],
]

/** Looks like `Tabs`. Real radio buttons, so the arrow keys and screen readers work by themselves. */
export function ThemeChoice({ className }: { className?: string }) {
  const theme = useTheme()
  const group = useSlidingMark(theme)
  // The menu and the profile can show it at the same time.
  const name = useId()

  return (
    <div ref={group} role="radiogroup" aria-label="Light or dark" className={cn('isolate grid grid-cols-3 gap-0.5 rounded-xl bg-line-soft p-1', className)}>
      {CHOICES.map(([value, label]) => (
        <label
          key={value}
          className="relative grid cursor-pointer place-items-center rounded-lg py-1 text-xs font-medium text-muted transition-colors duration-150 hover:text-ink has-checked:text-ink forced-colors:has-checked:shadow-card has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-mark max-lg:min-h-11"
        >
          <SlidingMark on={theme === value} className="rounded-lg bg-raised shadow-card forced-colors:hidden" />
          <input
            type="radio"
            name={name}
            className="sr-only"
            checked={theme === value}
            onChange={() => chooseTheme(value)}
          />
          {label}
        </label>
      ))}
    </div>
  )
}
