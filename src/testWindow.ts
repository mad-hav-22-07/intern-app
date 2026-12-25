import { vi } from 'vitest'

// jsdom has no media queries. Tests see a laptop, unless one says otherwise with `vi.mocked(window.matchMedia)`.
window.matchMedia = vi.fn((media: string) => Object.assign(new EventTarget(), { media, matches: true }) as MediaQueryList)
window.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
