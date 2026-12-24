import { Card } from '@/components/ui/Card'
import { SectionTitle } from '@/components/ui/Page'
import type { Advice } from '@/data/advice'

export function AdviceList({ title, items }: { title: string; items: Advice[] }) {
  return (
    <section>
      <SectionTitle>{title}</SectionTitle>
      <Card>
        <ul className="divide-y divide-line">
          {items.map(({ text, sources }) => (
            <li key={text} className="grid grid-cols-[minmax(0,65ch)_1fr] gap-10 px-5 py-3 text-sm">
              <p>{text}</p>
              <p className="pt-0.5 text-xs text-muted">
                {sources.map(({ name, url }, i) => (
                  <span key={url}>
                    {i > 0 && ', '}
                    <a href={url} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                      {name}
                    </a>
                  </span>
                ))}
              </p>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  )
}
