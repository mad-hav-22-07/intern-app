import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

const QUERY = '(min-width: 1024px)'

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

/** Below 1024 px, shows a message instead of the app. `index.css` hides everything else. */
export function LaptopOnly({ children }: { children: ReactNode }) {
  const wide = useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches)
  const [opened, setOpened] = useState(wide)
  if (wide && !opened) setOpened(true)

  return (
    <>
      {opened && children}
      {!wide &&
        createPortal(
          <main data-small-screen className="grid min-h-dvh place-items-center p-8">
            <div className="max-w-sm">
              <h1 className="text-xl font-semibold">Open this on a laptop</h1>
              <p className="mt-2 text-sm text-muted">
                Internship Prep needs a window at least 1024 pixels wide for now. If you are on a
                laptop, widen the window or zoom out.
              </p>
            </div>
          </main>,
          document.body,
        )}
    </>
  )
}
