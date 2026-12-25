/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
import type { Page } from 'playwright-core'
import { same, shows } from './check'
import { PHONE } from './visit'

/** Upright, on its side, and a tablet. */
export const SIZES = [PHONE, { width: 740, height: 360 }, { width: 768, height: 1024 }]

/**
 * What a finger would trip over on the page that is open, in words. Empty when there is nothing: the page doesn't
 * scroll sideways, and everything to press is in the open and 44 px high. Links inside a sentence may be lower.
 */
export async function misfits(page: Page, within = 'body'): Promise<string[]> {
  // tsx wraps every named function in a call to this, which the page doesn't have.
  await page.evaluate('globalThis.__name ??= (named) => named')
  return page.evaluate((within) => {
    const LEAST = 44
    const CONTROLS = 'a[href], button, input, select, textarea, summary, [role="button"], [tabindex="0"]'
    const found: string[] = []
    const width = document.documentElement.clientWidth
    const nameOf = (el: Element) => {
      const text = el.getAttribute('aria-label') ?? ((el as HTMLElement).innerText || el.getAttribute('name') || '')
      return `${el.tagName.toLowerCase()} "${text.replace(/\s+/g, ' ').trim().slice(0, 40)}"`
    }

    if (document.documentElement.scrollWidth > width) {
      const wide = [...document.body.querySelectorAll('*')].filter((el) => el.getBoundingClientRect().right > width + 1)
      const deepest = wide.find((el) => !wide.some((other) => other !== el && el.contains(other)))
      found.push(`scrolls sideways, because of ${deepest ? nameOf(deepest) : 'something out of sight'}`)
    }

    for (const el of document.querySelector(within)!.querySelectorAll<HTMLElement>(CONTROLS)) {
      if (el.matches(':disabled') || !el.checkVisibility({ visibilityProperty: true })) continue
      el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })
      // A link over two lines has a box for each.
      let [box] = el.getClientRects()
      const labels = [...((el as HTMLInputElement).labels ?? [])]
      // Hidden inside its label, which is then what they press.
      if (labels.length && box?.width <= 1) [box] = labels[0].getClientRects()
      const isOnPage = box && box.right > 0 && box.bottom > 0 && box.width > 1 && box.height > 1
      if (!isOnPage) continue

      const at = (x: number, y: number) => document.elementFromPoint(x, y)
      const isIt = (hit: Element | null) => !!hit && (el.contains(hit) || labels.some((label) => label.contains(hit)))
      const x = Math.min(width - 1, Math.max(0, box.left + box.width / 2))
      const middle = box.top + box.height / 2
      if (!isIt(at(x, middle))) {
        const over = at(x, middle)
        found.push(`${nameOf(el)} is covered by ${over ? nameOf(over) : 'nothing on screen'}`)
        continue
      }
      const reach = (step: 1 | -1) => {
        let far = 0
        while (far < LEAST && isIt(at(x, middle + step * (far + 1)))) far++
        return far
      }
      const height = reach(1) + reach(-1) + 1
      const inSentence =
        getComputedStyle(el).display === 'inline' &&
        [...el.parentElement!.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && /\p{L}{2}/u.test(n.textContent!))
      // Two rows of 44 px share the line between them, above and below.
      if (height < LEAST - 2 && !inSentence) found.push(`${nameOf(el)} is ${height} px high for a finger`)
    }
    window.scrollTo(0, 0)
    return found
  }, within)
}

/** A press on something far down one page must not leave the next one, at the same address, scrolled as far. */
export async function opensAtTop(page: Page, title: string) {
  await shows(page.getByRole('heading', { level: 1 }), title)
  await page.waitForLoadState('networkidle')
  same(await page.evaluate('scrollY'), 0, `how many pixels down "${title}" opens:`)
}

/** For what is behind a press, such as a paper: checks it at every size, and leaves the phone upright. */
export async function fitsEverySize(page: Page, what: string, within?: string) {
  for (const size of SIZES) {
    await page.setViewportSize(size)
    same(await misfits(page, within), [], `what is wrong with ${what}, ${size.width} wide:`)
  }
  await page.setViewportSize(PHONE)
}
