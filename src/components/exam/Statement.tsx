import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { Difficulty } from '@/components/ui/Difficulty'
import type { BankDifficulty } from '@/data/questionBank'
import { cn } from '@/lib/cn'

/** Statements are written with `code`, *emphasis* and **strong**. Nothing else is parsed. */
export function Inline({ text }: { text: string }) {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^\s*][^*]*\*)/).map((part, i) => {
    if (i % 2 === 0) return part
    if (part.startsWith('`')) {
      return (
        <code key={i} className="rounded-md bg-surface-2 px-1 py-0.5 font-mono text-xs">
          {part.slice(1, -1)}
        </code>
      )
    }
    if (part.startsWith('**')) return <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong>
    return <em key={i}>{part.slice(1, -1)}</em>
  })
}

/** What a coding and a SQL problem have in common: title, text and hints. `children` go between. */
export function Statement({
  title,
  difficulty,
  topics,
  paragraphs,
  hints,
  className,
  children,
}: {
  title: string
  difficulty: BankDifficulty
  topics: string[]
  paragraphs: string[]
  hints: string[]
  className?: string
  children: ReactNode
}) {
  const [shown, setShown] = useState(0)

  return (
    // A click in it has to focus it, or the arrow keys and Page Down would not scroll it.
    <section tabIndex={-1} className={cn('scroll-thin min-h-0 overflow-y-auto p-6 outline-none max-lg:px-(--edge) max-lg:pb-[calc(1.5rem+var(--safe-bottom))]', className)}>
      <div className="max-w-2xl space-y-7">
        <div>
          <h1 className="text-xl font-semibold">{title}</h1>
          <p className="mt-2 flex items-center gap-2 text-xs text-muted">
            <Difficulty level={difficulty} />
            {topics.join(', ')}
          </p>
        </div>

        <div className="space-y-3 text-sm leading-relaxed">
          {paragraphs.map((text, i) => (
            <p key={i}>
              <Inline text={text} />
            </p>
          ))}
        </div>

        {children}

        <div>
          <h2 className="text-sm font-semibold">Hints</h2>
          {shown > 0 && (
            <ol className="mt-2 list-decimal space-y-2 pl-4 text-sm leading-relaxed marker:text-muted">
              {hints.slice(0, shown).map((hint, i) => (
                <li key={i} className="anim-in">
                  <Inline text={hint} />
                </li>
              ))}
            </ol>
          )}
          {shown < hints.length && (
            <Button size="sm" className="mt-3" onClick={() => setShown((n) => n + 1)}>
              Show hint {shown + 1} of {hints.length}
            </Button>
          )}
        </div>
      </div>
    </section>
  )
}
