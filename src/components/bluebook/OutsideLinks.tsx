import { useState, type ReactNode } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import type { Finding, WriteUp } from '@/data/writeUps'
import { useWriteUps } from '@/hooks/useWriteUps'
import { PageDate } from './PageDate'

const FIRST_ROWS = 4

function PageLink({ writeUp, children }: { writeUp: WriteUp; children?: ReactNode }) {
  return (
    <>
      <a href={writeUp.url} target="_blank" rel="noopener noreferrer" className="link tap">
        {children ?? writeUp.title}
      </a>
      {'\u2060'}
      <ArrowUpRight className="ml-1 inline size-3.5 text-muted" aria-label="Opens in a new tab" />
    </>
  )
}

function LinkList({ title, writeUps }: { title: string; writeUps: WriteUp[] }) {
  const [showAll, setShowAll] = useState(false)
  if (!writeUps.length) return null
  // A button that reveals one more link takes as much room as the link.
  const rows = showAll || writeUps.length === FIRST_ROWS + 1 ? writeUps : writeUps.slice(0, FIRST_ROWS)

  return (
    <section>
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      <ul className="space-y-4">
        {rows.map((w) => (
          <li key={w.url}>
            <PageLink writeUp={w} />
            <p className="max-w-[80ch]">{w.learn}</p>
            <p className="text-xs text-muted">
              {w.source} · <PageDate writeUp={w} />
            </p>
          </li>
        ))}
      </ul>
      {rows.length < writeUps.length && (
        <Button size="sm" className="mt-4" onClick={() => setShowAll(true)}>
          Show {writeUps.length - rows.length} more
        </Button>
      )}
    </section>
  )
}

function Sources({ writeUps: [first, ...others] }: { writeUps: WriteUp[] }) {
  if (!others.length) {
    return (
      <p className="mt-0.5 text-xs text-muted">
        Source: <PageLink writeUp={first} />
      </p>
    )
  }
  return (
    <details className="mt-0.5 text-xs">
      <summary className="w-fit cursor-pointer text-muted hover:text-ink">{others.length + 1} sources</summary>
      <ul className="mt-1.5 space-y-1 pl-3.5 max-lg:mt-3 max-lg:space-y-2">
        {[first, ...others].map((w) => (
          <li key={w.url}>
            <PageLink writeUp={w} />
            <span className="ml-1.5 text-muted max-sm:ml-0 max-sm:block">
              {w.source} · <PageDate writeUp={w} />
            </span>
          </li>
        ))}
      </ul>
    </details>
  )
}

function Findings({ findings, all }: { findings: Finding[]; all: WriteUp[] }) {
  if (!findings.length) return null
  return (
    <section>
      <h3 className="mb-3 text-sm font-semibold">Main points from these pages</h3>
      <ul className="space-y-4">
        {findings.map((f) => (
          <li key={f.text}>
            <p className="text-xs text-muted">{f.from === 'company' ? 'The company says' : 'Several students say'}</p>
            <p className="max-w-[80ch]">{f.text}</p>
            <Sources writeUps={all.filter((w) => f.sources.includes(w.url))} />
          </li>
        ))}
      </ul>
    </section>
  )
}

/** What is known about a company from outside our Blue Book. Nothing at all when nothing is. */
export function OutsideLinks({ company }: { company: string }) {
  const { loaded, failed, retry } = useWriteUps()

  if (failed) {
    return (
      <div className="flex items-center gap-3 border-t border-line pt-6">
        <p>The links to other sites didn’t load. Check your connection.</p>
        <Button size="sm" onClick={retry}>Try again</Button>
      </div>
    )
  }
  const writeUps = loaded?.WRITE_UPS.filter((w) => w.companies.includes(company)) ?? []
  const findings = loaded?.FINDINGS.filter((f) => f.companies.includes(company)) ?? []
  if (!loaded || (!writeUps.length && !findings.length)) return null

  return (
    <div className="space-y-8 border-t border-line pt-8">
      <div>
        <h2 className="text-xl font-semibold">From outside the Blue Book</h2>
        <p className="text-xs text-muted">
          Pages on other sites, newest first. Rounds change from year to year, so check the date.
        </p>
      </div>
      <LinkList title="What the company says" writeUps={writeUps.filter((w) => w.official)} />
      <LinkList title="Write-ups and forum posts by others" writeUps={writeUps.filter((w) => !w.official)} />
      <Findings findings={findings} all={loaded.WRITE_UPS} />
    </div>
  )
}
