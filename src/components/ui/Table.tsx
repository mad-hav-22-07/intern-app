import type { TableHTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

/** For facts to compare down a column. It has no box, so its lines start and end where the page does. */
export function Table({ className, ...rest }: TableHTMLAttributes<HTMLTableElement>) {
  return <table className={cn('w-full table-fixed text-left text-sm', className)} {...rest} />
}

/** Give every column but the widest one a width. */
export function Th({ className, ...rest }: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      scope="col"
      className={cn('border-b border-line pb-2 pr-6 text-xs font-medium text-muted last:pr-0', className)}
      {...rest}
    />
  )
}

export function Td({ className, ...rest }: TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn('border-b border-line-soft py-3 pr-6 last:pr-0 [tr:last-child>&]:border-b-0', className)} {...rest} />
}
