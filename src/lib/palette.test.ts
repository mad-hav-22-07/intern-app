import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

const css = readFileSync('src/index.css', 'utf8')

function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(`\n${selector} {`)
  const block = css.slice(start, css.indexOf('\n}', start)).replace(/\/\*[^]*?\*\//g, '')
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([^]+?);\n/g)].map(([, name, value]) => [name, value]))
}

const light = tokens(':root')
const dark = { ...light, ...tokens(":root[data-theme='dark']") }
const themes = { light, dark, 'dark, in a menu or dialog': { ...dark, ...tokens(":root[data-theme='dark'] .shadow-float") } }

type Rgb = [number, number, number]

/** `warn/8` is that token at 8%, as in Tailwind. A colour you can see through lies on `under`. */
function rgb(theme: Record<string, string>, token: string, under: Rgb): Rgb {
  const [name, percent = '100'] = token.split('/')
  const value = theme[name]
  const parts = value.startsWith('#')
    ? [1, 3, 5].map((at) => parseInt(value.slice(at, at + 2), 16))
    : value.match(/[\d.]+/g)!.map(Number)
  const alpha = ((parts[3] ?? 1) * Number(percent)) / 100
  return under.map((below, i) => below + (parts[i] - below) * alpha) as Rgb
}

function brightness(colour: Rgb) {
  const [r, g, b] = colour.map((part) => (part <= 10.31475 ? part / 3294.6 : ((part / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(theme: Record<string, string>, text: string, on: string) {
  const page = rgb(theme, 'surface', [0, 0, 0])
  const back = rgb(theme, on, on.startsWith('nav') ? rgb(theme, 'nav', page) : page)
  const [low, high] = [brightness(rgb(theme, text, back)), brightness(back)].sort((a, b) => a - b)
  return (high + 0.05) / (low + 0.05)
}

/** The backgrounds each text colour is used on. Add to it when a page puts text somewhere new. */
const USED_ON: Record<string, string[]> = {
  ink: ['bg', 'surface', 'surface-2', 'raised', 'line-soft', 'accent-soft', 'mark-soft', 'correct-soft', 'selection'],
  muted: ['bg', 'surface', 'surface-2', 'raised', 'line-soft', 'accent-soft', 'mark-soft', 'correct-soft'],
  mark: ['bg', 'surface', 'mark-soft'],
  correct: ['bg', 'surface', 'surface-2', 'correct-soft'],
  warn: ['bg', 'surface', 'surface-2', 'warn/8'],
  danger: ['bg', 'surface', 'surface-2', 'danger/8', 'danger/14'],
  'accent-fg': ['accent', 'accent-dim'],
  'mark-fg': ['mark'],
  'correct-fg': ['correct-fill'],
  'nav-ink': ['nav', 'nav-2', 'nav-on', 'nav-line/60'],
  'nav-muted': ['nav', 'nav-2'],
  // On `nav-on` it is only an icon.
  'nav-accent': ['nav'],
  'nav-correct': ['nav'],
  'nav-low-fg': ['nav-low'],
  'code-key': ['bg', 'surface', 'surface-2'],
  'code-str': ['bg', 'surface', 'surface-2'],
  'code-num': ['bg', 'surface', 'surface-2'],
  'code-com': ['bg', 'surface', 'surface-2'],
}

test.each(Object.entries(themes))('%s: every text can be read on what is behind it', (_, theme) => {
  const tooFaint = Object.entries(USED_ON).flatMap(([text, backs]) =>
    backs
      .map((on) => ({ on, ratio: contrast(theme, text, on) }))
      .filter(({ ratio }) => ratio < 4.5)
      .map(({ on, ratio }) => `${text} on ${on}: ${ratio.toFixed(2)}`),
  )
  expect(tooFaint).toEqual([])
})

test('dark has its own value for everything but these', () => {
  const same = Object.keys(light).filter((name) => dark[name] === light[name])
  expect(same.sort()).toEqual([
    'accent', 'accent-fg', 'bar', 'correct-fg', 'edge', 'keyboard', 'nav-accent', 'nav-correct', 'nav-ink', 'nav-muted', 'paper', 'safe-bottom',
    'tick-white',
  ])
})

test('the bar a phone draws above the page is as dark as the site’s own', () => {
  const page = readFileSync('index.html', 'utf8')
  const code = readFileSync('src/lib/theme.ts', 'utf8')
  expect(/name="theme-color" content="(.+?)"/.exec(page)![1]).toBe(light.nav)
  expect(/theme-color"]'\)\.content = '(.+?)'/.exec(page)![1]).toBe(dark.nav)
  expect(/BAR = \{ light: '(.+?)', dark: '(.+?)' \}/.exec(code)!.slice(1)).toEqual([light.nav, dark.nav])
})
