/**
 * Keeps `--keyboard` in `index.css` at the height that an iPhone's keyboard covers. An Android phone makes the page
 * shorter instead, because of the viewport line in `index.html`, so there it stays 0.
 */
export function watchKeyboard() {
  const view = window.visualViewport
  if (!view) return
  const measure = () => {
    // Zoomed in with two fingers, the view is smaller too.
    const covered = view.scale < 1.01 ? window.innerHeight - view.height - view.offsetTop : 0
    document.documentElement.style.setProperty('--keyboard', `${Math.max(0, Math.round(covered))}px`)
  }
  view.addEventListener('resize', measure)
  view.addEventListener('scroll', measure)
}
