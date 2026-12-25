import { Link } from 'react-router-dom'
import { RowGroup } from '@/components/ui/RowGroup'
import type { WriteUp } from '@/data/writeUps'
import { yearLabel } from '@/lib/writeUpsView'

/** One part of the list, by year. */
export function WriteUpList({ writeUps }: { writeUps: WriteUp[] }) {
  const years = [...new Set(writeUps.map(yearLabel))]

  return years.map((year) => {
    const pages = writeUps.filter((w) => yearLabel(w) === year)
    return (
      <RowGroup key={year} title={year} count={pages.length}>
        {pages.map((w) => (
          <li key={w.url} className="stack-row flex items-start gap-6 py-3">
            <div className="stack-main min-w-0 flex-1 wrap-anywhere">
              <a href={w.url} target="_blank" rel="noopener noreferrer" className="tap text-sm font-medium hover:underline">
                {w.title}
              </a>
              <p className="mt-0.5 max-w-[70ch] text-xs text-muted">{w.learn}</p>
            </div>
            <div className="w-44 shrink-0 text-xs max-sm:flex max-sm:w-full max-sm:items-baseline max-sm:gap-3 max-sm:pt-1">
              {w.companies.length > 0 && (
                <Link
                  to={`/blue-book?${new URLSearchParams({ q: w.companies[0], profile: 'all' })}`}
                  title={`${w.companies[0]} in the Blue Book`}
                  className="link tap line-clamp-2 max-sm:max-w-3/5 max-sm:shrink-0"
                >
                  {w.companies[0]}
                </Link>
              )}
              <p className="mt-0.5 line-clamp-2 text-muted max-sm:mt-0" title={w.source}>{w.source}</p>
            </div>
          </li>
        ))}
      </RowGroup>
    )
  })
}
