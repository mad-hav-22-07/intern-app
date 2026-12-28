import type { ComponentProps } from 'react'
import { useRow } from '@/lib/keepFocus'

/** A row whose buttons can take it off the list. */
export function Row(props: ComponentProps<'li'>) {
  return <li ref={useRow()} tabIndex={-1} {...props} />
}
