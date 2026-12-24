import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import type { WriteUp } from '@/data/writeUps'
import { KINDS } from '@/lib/writeUpsView'
import { cn } from '@/lib/cn'
import { PageDate } from './PageDate'

const PAGE = 100
const head = 'px-3 py-2.5 text-left text-xs font-medium text-muted'

export function WriteUpList({ writeUps }: { writeUps: WriteUp[] }) {
  const [count, setCount] = useState(PAGE)

  return (
    <Card className="overflow-hidden">
      <table className="w-full table-fixed text-xs">
        <thead className="border-b border-line bg-surface-2">
          <tr>
            <th scope="col" className={head}>Page</th>
            <th scope="col" className={cn(head, 'w-[16%]')}>Company</th>
            <th scope="col" className={cn(head, 'w-[13%]')}>Kind</th>
            <th scope="col" className={cn(head, 'w-[18%]')}>From</th>
            <th scope="col" className={cn(head, 'w-[14%]')}>Date</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line-soft">
          {writeUps.slice(0, count).map((w) => (
            <tr key={w.url} className="align-top hover:bg-surface-2">
              <td className="px-3 py-2.5">
                <a
                  href={w.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium underline-offset-2 hover:text-accent hover:underline"
                >
                  {w.title}
                </a>
                <p className="text-muted">{w.learn}</p>
              </td>
              <td className="px-3 py-2.5">
                {w.companies.length > 0 && (
                  <Link
                    to={`/blue-book?${new URLSearchParams({ q: w.companies[0] })}`}
                    title={`${w.companies[0]} in the Blue Book`}
                    className="line-clamp-2 text-accent hover:underline"
                  >
                    {w.companies[0]}
                  </Link>
                )}
              </td>
              <td className="px-3 py-2.5">
                {KINDS[w.kind]}
                {w.official && <p className="text-muted">By the company</p>}
              </td>
              <td className="px-3 py-2.5 text-muted">{w.source}</td>
              <td className="px-3 py-2.5 text-muted"><PageDate writeUp={w} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      {writeUps.length > count && (
        <div className="flex items-center gap-3 border-t border-line px-3 py-3">
          <Button size="sm" onClick={() => setCount(count + PAGE)}>
            Show {Math.min(PAGE, writeUps.length - count)} more
          </Button>
          <p className="text-xs text-muted tabular-nums">
            {count} of {writeUps.length} shown
          </p>
        </div>
      )}
    </Card>
  )
}
