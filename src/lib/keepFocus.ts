import { useLayoutEffect, useRef } from 'react'

/** Call it before what has the focus goes: the keyboard's place on the page would go with it. */
export function keepFocus(pressed?: Element) {
  const around = pressed?.closest<HTMLElement>('[role="dialog"]') ?? document.getElementById('content')
  around?.focus({ preventScroll: true })
}

/** The row of a list around a button, or its own part where rows are inside each other. Needs `tabIndex={-1}`. */
export function focusRow(inside: Element) {
  const row = inside.closest('li')!
  const own = row.querySelector<HTMLElement>(':scope > [tabindex="-1"]') ?? row
  own.focus()
}

/** For an `li` that can go away. The focus it holds goes to the row beside it, or else to the page. */
export function useRow() {
  const row = useRef<HTMLLIElement>(null)
  // Its cleanup runs while the row is still among the others.
  useLayoutEffect(() => {
    const li = row.current!
    return () => {
      if (!li.contains(document.activeElement)) return
      const next = li.nextElementSibling ?? li.previousElementSibling ?? li.parentElement?.closest('li')
      if (next) focusRow(next)
      else keepFocus()
    }
  }, [])
  return row
}
