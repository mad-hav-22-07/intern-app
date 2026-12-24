import type { ReactNode } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { OutsideLinks } from '@/components/bluebook/OutsideLinks'
import { Badge } from '@/components/ui/Badge'
import { Button, buttonClass } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { CompanyLogo } from '@/components/ui/CompanyLogo'
import { EmptyState, Skeleton } from '@/components/ui/Page'
import { BRANCHES, useCompanies } from '@/data/bluebook'
import { metaFor } from '@/data/companyMeta'
import { ROLE_MAP } from '@/data/roles'
import { cutoffLabel, stated } from '@/lib/bluebookView'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold">{title}</h2>
      {children}
    </section>
  )
}

const link = 'text-accent hover:underline'

export default function BlueBookCompany() {
  const { companyId } = useParams()
  const { state } = useLocation()
  const { companies, error, retry } = useCompanies()

  const back = (
    <Link
      to={`/blue-book${state?.list ?? ''}`}
      className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-ink"
    >
      <ArrowLeft className="size-3.5" /> Blue Book
    </Link>
  )

  if (error) {
    return (
      <div className="space-y-5">
        {back}
        <EmptyState
          title="This entry didn't load"
          sub={error}
          action={<Button onClick={retry}>Try again</Button>}
        />
      </div>
    )
  }
  if (!companies) {
    return (
      <div className="space-y-5" aria-busy aria-label="Loading entry">
        {back}
        <Skeleton className="h-14 w-80" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    )
  }

  const index = companies.findIndex((c) => c.id === companyId)
  const c = companies[index]
  if (!c) {
    return (
      <div className="space-y-5">
        {back}
        <EmptyState
          title="No entry at this address"
          sub="The link may be old. Go back to the Blue Book and search for the company."
        />
      </div>
    )
  }

  const meta = metaFor(c.name)
  const others = companies.filter((x) => x.name === c.name && x.id !== c.id)
  // A fact the book doesn't give is left out, because a dash reads like a value.
  const facts = [
    ['Stipend', stated(c.stipend)],
    ['Full-time CTC', c.ctc],
    ['CGPA cutoff', cutoffLabel(c)],
    ['Branches', c.allBranches ? 'All' : c.depts.map((d) => BRANCHES[d] ?? d).join(', ')],
    ['Location', stated(c.location)],
    ['Slot', c.day],
    ['Applied', c.applied],
    ['Shortlisted', c.shortlisted],
    ['Offers', c.offers],
  ].filter(([, value]) => value !== undefined && value !== null && value !== '')

  const step = (to: number, label: string, icon: ReactNode) =>
    companies[to] && (
      <Link
        to={`/blue-book/${companies[to].id}`}
        state={state}
        aria-label={`${label}: ${companies[to].name}`}
        title={companies[to].name}
        className="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"
      >
        {icon}
      </Link>
    )

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        {back}
        <div className="flex gap-1">
          {step(index - 1, 'Previous entry', <ChevronLeft className="size-4" />)}
          {step(index + 1, 'Next entry', <ChevronRight className="size-4" />)}
        </div>
      </div>

      <div className="flex items-start gap-3.5">
        <CompanyLogo name={c.name} domain={meta?.domain} size={48} />
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{c.name}</h1>
          <p className="mt-1 text-sm text-muted">
            {[c.role, ROLE_MAP[c.profile].label, c.edition].join(' · ')}
          </p>
        </div>
        <Link to={`/assistant?company=${encodeURIComponent(c.id)}`} className={buttonClass('secondary', 'md', 'ml-auto')}>
          Ask about this company
        </Link>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="max-w-3xl space-y-7 text-sm leading-relaxed">
          {c.rounds.length > 0 && (
            <Section title="Selection rounds">
              <ol className="list-decimal space-y-1.5 pl-5 marker:text-muted">
                {c.rounds.map((round, i) => (
                  <li key={i}>{round}</li>
                ))}
              </ol>
            </Section>
          )}
          {c.feedback.length > 0 && (
            <Section title="What students said">
              <ul className="list-disc space-y-2 pl-5 marker:text-muted">
                {c.feedback.map((said, i) => (
                  <li key={i}>{said}</li>
                ))}
              </ul>
            </Section>
          )}
          {!!c.prepareTopics?.length && (
            <Section title="What to prepare">
              <div className="flex flex-wrap gap-1.5">
                {c.prepareTopics.map((topic) => (
                  <Badge key={topic} tone="outline">{topic}</Badge>
                ))}
              </div>
            </Section>
          )}
          {c.jd && (
            <Section title="The role">
              <p>{c.jd}</p>
            </Section>
          )}
          {meta?.about && (
            <Section title="What the company does">
              <p>{meta.about}</p>
            </Section>
          )}
          <OutsideLinks key={c.name} company={c.name} />
        </div>

        <div className="space-y-6 text-xs">
          <Card className="p-5">
            <dl className="space-y-3">
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="break-words">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>
          {others.length > 0 && (
            <Section title="Other entries">
              <ul className="space-y-1.5">
                {others.map((o) => (
                  <li key={o.id}>
                    <Link to={`/blue-book/${o.id}`} state={state} className={link}>
                      {o.role}
                    </Link>
                    <span className="ml-1.5 text-xs text-muted">{o.edition}</span>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {!!meta?.links?.length && (
            <Section title="Links">
              <ul className="space-y-1.5">
                {meta.links.map((l) => (
                  <li key={l.url}>
                    <a href={l.url} target="_blank" rel="noreferrer" className={link}>
                      {l.label}
                      <ExternalLink className="ml-1 inline size-3" aria-label="(opens in a new tab)" />
                    </a>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          <p className="text-xs leading-relaxed text-muted">
            Summarised from the {c.edition} Blue Book.
          </p>
        </div>
      </div>
    </div>
  )
}
