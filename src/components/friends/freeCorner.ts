import { isWide } from '@/hooks/useWide'

const GAP = 24
const PHONE_GAP = 12
const SIDEBAR = 240
const CONTROLS = 'a, button, input, select, textarea, summary, [tabindex="0"]'

/** What the phone's own bar and its keyboard cover, from `index.css`. */
function covered() {
  const style = getComputedStyle(document.documentElement)
  const px = (name: string) => parseFloat(style.getPropertyValue(name)) || 0
  return Math.max(px('--safe-bottom'), px('--keyboard'))
}

/**
 * The corner where a popup covers the fewest things to press, and never the one with the mouse or the focus on it
 * while another is free. On a phone, the bottom or right under the bar. `current` wins when it is as good as any.
 * Returned as an index, and the place it stands for.
 */
export function freeCorner(popup: HTMLElement, current: number) {
  const { offsetWidth: width, offsetHeight: height } = popup
  const wide = isWide()
  const gap = wide ? GAP : PHONE_GAP
  const right = document.documentElement.clientWidth - width - gap
  const bottom = window.innerHeight - covered() - height - gap
  // The editor pages have none.
  const hasSidebar = document.querySelector('nav[aria-label="Main"]') !== null
  const bar = document.querySelector('[data-bar]')?.getBoundingClientRect().bottom ?? 0
  const corners = [
    { left: right, top: bottom, cost: 0 },
    ...(wide ? [{ left: hasSidebar ? SIDEBAR + gap : gap, top: bottom, cost: 0 }] : []),
    // Next to the title of the page, so only when the others are much worse.
    { left: right, top: wide ? gap : bar + gap, cost: 3 },
  ]
  const inUse = new Set([document.activeElement, ...document.querySelectorAll(':hover')])
  const controls = [...document.querySelectorAll(CONTROLS)]
    .filter((el) => !popup.contains(el))
    .map((el) => ({ box: el.getBoundingClientRect(), cost: inUse.has(el) ? 1000 : 1 }))
    .filter(({ box }) => box.width > 0)

  const costOf = ({ left, top, cost: start }: (typeof corners)[number]) =>
    controls.reduce((sum, { box, cost }) => {
      const covers = box.left < left + width && box.right > left && box.top < top + height && box.bottom > top
      return covers ? sum + cost : sum
    }, start)
  const costs = corners.map(costOf)
  const least = Math.min(...costs)
  const index = costs[current] === least ? current : costs.indexOf(least)
  return { index, ...corners[index] }
}
