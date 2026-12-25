import type { TableHTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

/**
 * For facts to compare down a column. It has no box, so its lines start and end where the page does.
 *
 * On a phone each row becomes a few lines of text without the column headings: the `main` cell on its own line, then
 * the others, each after its `label`. An empty one is left out. The line under the headings stays, as in other lists.
 */
export function Table({ className, ...rest }: TableHTMLAttributes<HTMLTableElement>) {
  return (
    <table
      className={cn(
        'w-full table-fixed text-left text-sm max-lg:block max-lg:border-t max-lg:border-line max-lg:[&>tbody]:block max-lg:[&>thead]:hidden',
        'max-lg:[&>tbody>tr]:flex max-lg:[&>tbody>tr]:flex-wrap max-lg:[&>tbody>tr]:items-baseline',
        'max-lg:[&>tbody>tr]:gap-x-4 max-lg:[&>tbody>tr]:gap-y-1 max-lg:[&>tbody>tr]:py-3.5',
        'max-lg:[&>tbody>tr]:border-b max-lg:[&>tbody>tr]:border-line-soft max-lg:[&>tbody>tr:last-child]:border-b-0',
        'max-lg:[&>tbody>tr>td]:w-auto max-lg:[&>tbody>tr>td]:max-w-full max-lg:[&>tbody>tr>td]:border-b-0',
        'max-lg:[&>tbody>tr>td]:p-0 max-lg:[&>tbody>tr>td]:text-left',
        className,
      )}
      {...rest}
    />
  )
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

export function Td({
  label,
  main,
  className,
  children,
  ...rest
}: TdHTMLAttributes<HTMLTableCellElement> & {
  /** What a phone shows before the fact. The words of the column heading. */
  label?: string
  /** What the row is about, such as a name. */
  main?: boolean
}) {
  return (
    <td
      data-label={label}
      className={cn(
        'border-b border-line-soft py-3 pr-6 last:pr-0 [tr:last-child>&]:border-b-0',
        // Leaves room for a number before it, but not for a fact after it.
        main && 'max-lg:min-w-0 max-lg:grow max-lg:basis-[calc(100%-3rem)]',
        label &&
          'max-lg:flex max-lg:has-[>div:empty]:hidden max-lg:gap-1.5 max-lg:before:shrink-0 max-lg:before:text-muted max-lg:before:content-[attr(data-label)]',
        !label && !main && 'max-lg:last:ml-auto',
        className,
      )}
      {...rest}
    >
      {/* Keeps a fact of several lines together beside its label. */}
      {label ? <div className="min-w-0">{children}</div> : children}
    </td>
  )
}
