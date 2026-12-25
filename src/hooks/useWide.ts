import { useSyncExternalStore } from 'react'

/** Tailwind's `lg`: from here up the site has its sidebar. */
const QUERY = '(min-width: 64rem)'

export const isWide = () => window.matchMedia(QUERY).matches

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

/** False on a phone. Only for what a phone gets instead of something else: for sizes and places use `max-lg:`. */
export const useWide = () => useSyncExternalStore(subscribe, isWide)

/** For a phone, when a press swaps the page for another at the same address. There the button was far down. */
export const phoneToTop = () => {
  if (!isWide()) window.scrollTo(0, 0)
}
