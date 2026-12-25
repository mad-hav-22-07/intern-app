const GAP = 24
const SIDEBAR = 240
const CONTROLS = 'a, button, input, select, textarea, summary, [tabindex="0"]'

/**
 * The corner where a popup covers the fewest things to press, and never the one with the mouse or the focus on it
 * while another is free. `current` wins when it is as good as any. Returned as an index, and the place it stands for.
 */
export function freeCorner(popup: HTMLElement, current: number) {
  const { offsetWidth: width, offsetHeight: height } = popup
  const right = document.documentElement.clientWidth - width - GAP
  const bottom = window.innerHeight - height - GAP
  // The two on the left are beside the sidebar, and at the edge of the pages that have none.
  const corners = [
    { left: right, top: bottom, cost: 0 },
    { left: SIDEBAR + GAP, top: bottom, cost: 0 },
    { left: GAP, top: bottom, cost: 0 },
    // Next to the title of the page, so only when the others are much worse.
    { left: right, top: GAP, cost: 3 },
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
