import { Inline } from '@/components/exam/Statement'

const BULLET = /^\s*[-*•]\s+/
const NUMBER = /^\s*\d+[.)]\s+/

/** The end of a reply still being written can open a bold part before it closes it. */
const closed = (text: string) => (text.split('**').length % 2 ? text : text.replace(/\*\*(?!.*\*\*)/s, ''))
/** Links and headings are never asked for, so only their words are kept. */
const plain = (line: string) => line.replace(/\[([^\]]+)\]\([^)\s]*\)/g, '$1').replace(/^#{1,6}\s+/, '')

/**
 * A reply as paragraphs and simple lists, with **bold** and `code` in them. Everything else is shown
 * as the text it is.
 */
export function ReplyText({ text }: { text: string }) {
  const blocks: { kind: 'p' | 'ul' | 'ol'; lines: string[] }[] = []
  let open = false
  for (const line of closed(text).split('\n')) {
    if (!line.trim()) {
      open = false
      continue
    }
    const kind = BULLET.test(line) ? 'ul' : NUMBER.test(line) ? 'ol' : 'p'
    const last = blocks.at(-1)
    const words = plain(line.replace(kind === 'ul' ? BULLET : kind === 'ol' ? NUMBER : '', ''))
    // A list goes on after an empty line, a paragraph doesn't.
    if (last?.kind === kind && (open || kind !== 'p')) last.lines.push(words)
    else blocks.push({ kind, lines: [words] })
    open = true
  }

  return (
    <div className="space-y-3 text-base leading-relaxed wrap-anywhere">
      {blocks.map(({ kind, lines }, i) => {
        if (kind === 'p') return <p key={i}><Inline text={lines.join(' ')} /></p>
        const items = lines.map((line, j) => <li key={j}><Inline text={line} /></li>)
        return kind === 'ul' ? (
          <ul key={i} className="list-disc space-y-1.5 pl-5 marker:text-muted">{items}</ul>
        ) : (
          <ol key={i} className="list-decimal space-y-1.5 pl-5 marker:text-muted">{items}</ol>
        )
      })}
    </div>
  )
}
