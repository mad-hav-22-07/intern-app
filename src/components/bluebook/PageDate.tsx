import { Badge } from '@/components/ui/Badge'
import type { WriteUp } from '@/data/writeUps'
import { isOld, whenLabel } from '@/lib/writeUpsView'

/** When a page was written, marked if that was long enough ago for the rounds to have changed. */
export function PageDate({ writeUp }: { writeUp: WriteUp }) {
  return (
    <span className="whitespace-nowrap">
      {whenLabel(writeUp)}
      {isOld(writeUp) && <Badge tone="warn" className="ml-1.5">Old</Badge>}
    </span>
  )
}
