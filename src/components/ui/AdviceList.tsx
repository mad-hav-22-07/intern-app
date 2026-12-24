import type { Advice } from '@/data/advice'

export function AdviceList({ items }: { items: Advice[] }) {
  return (
    <ul className="divide-y divide-line-soft">
      {items.map(({ text, sources }) => (
        <li key={text} className="py-3.5 text-sm first:pt-0">
          <p className="max-w-[70ch]">{text}</p>
          <p className="mt-1 text-xs text-muted">
            {sources.map(({ name, url }, i) => (
              <span key={url}>
                {i > 0 && ', '}
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="underline decoration-control/50 underline-offset-3 hover:text-ink hover:decoration-current"
                >
                  {name}
                </a>
              </span>
            ))}
          </p>
        </li>
      ))}
    </ul>
  )
}
