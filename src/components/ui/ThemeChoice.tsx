import { useId } from 'react'
import { cn } from '@/lib/cn'
import { chooseTheme, useTheme, type Theme } from '@/lib/theme'

const CHOICES: [Theme, string][] = [
  ['light', 'Light'],
  ['dark', 'Dark'],
  ['device', 'Device'],
]

/** Looks like `Tabs`. Real radio buttons, so the arrow keys and screen readers work by themselves. */
export function ThemeChoice({ className }: { className?: string }) {
  const theme = useTheme()
  // The menu and the profile can show it at the same time.
  const name = useId()

  return (
    <div role="radiogroup" aria-label="Light or dark" className={cn('grid grid-cols-3 gap-0.5 rounded-xl bg-line-soft p-1', className)}>
      {CHOICES.map(([value, label]) => (
        <label
          key={value}
          className="grid cursor-pointer place-items-center rounded-lg py-1 text-xs font-medium text-muted transition-colors duration-150 hover:text-ink has-checked:bg-raised has-checked:text-ink has-checked:shadow-card has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-mark max-lg:min-h-11"
        >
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
