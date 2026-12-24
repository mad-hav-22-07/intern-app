import { cn } from '@/lib/cn'

// Leaves out trailing punctuation, so "see https://x.com/y." doesn't link the full stop.
const URL_RE = /(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]])/g

/** Plain text with its line breaks kept and web addresses made clickable. */
export function RichText({ children, className }: { children: string; className?: string }) {
  return (
    <p className={cn('whitespace-pre-wrap [overflow-wrap:anywhere]', className)}>
      {/* Splitting on one capture group puts every link at an odd index. */}
      {children.split(URL_RE).map((part, i) =>
        i % 2 === 1 ? (
          <a
            key={i}
            href={part}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="text-accent underline decoration-accent/30 underline-offset-2 transition-colors hover:decoration-accent"
          >
            {part.replace(/^https?:\/\//, '')}
          </a>
        ) : (
          part
        ),
      )}
    </p>
  )
}
