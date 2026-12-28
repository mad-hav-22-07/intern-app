import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { useApp } from '@/context/AppContext'
import { useBrowserNotices } from '@/lib/browserNotices'
import { cn } from '@/lib/cn'

/** The switch for the browser's own notifications. `inProfile` is where a student looks when they don't arrive. */
export function BrowserNotices({ inProfile, className }: { inProfile?: boolean; className?: string }) {
  const { state, turnOn, turnOff } = useBrowserNotices(useApp().profile.rollNo)
  const [asked, setAsked] = useState(false)

  if (state === 'unsupported') {
    return inProfile && <p className="text-sm">This browser can’t show notifications. Challenges still appear on the site.</p>
  }
  // Elsewhere it is said once, when the student has just pressed the button.
  if (state === 'blocked' && !inProfile && !asked) return null

  return (
    <div className={cn('flex items-center justify-between gap-8 max-sm:flex-col max-sm:items-start max-sm:gap-3', className)}>
      <p role="status" className="max-w-[70ch] text-sm text-muted">
        {state === 'blocked'
          ? 'Your browser blocks notifications from this site. To allow them, click the icon at the left end of the address bar, allow notifications there, and come back to this page.'
          : state === 'on'
            ? 'Your browser tells you about challenges while this site is open in another tab, until 30 minutes after you last used it.'
            : 'Your browser can tell you about challenges while this site is open in another tab. When it isn’t open, nothing arrives.'}
      </p>
      {state !== 'blocked' && (
        <Button
          size="sm"
          onClick={() => {
            if (state === 'on') return turnOff()
            setAsked(true)
            void turnOn()
          }}
        >
          {state === 'on' ? 'Turn off' : 'Turn on browser notifications'}
        </Button>
      )}
    </div>
  )
}
