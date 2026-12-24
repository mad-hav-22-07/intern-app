import type { ForumComment, ForumPost } from '@shared/contracts/forum'

/** Who wrote it. The server sends no author at all for anonymous posts. */
export function Byline({ item: { author, isMine } }: { item: Pick<ForumPost | ForumComment, 'author' | 'isMine'> }) {
  if (isMine) return author ? 'You' : 'You, anonymously'
  if (!author) return 'Anonymous'
  return (
    <span className="[overflow-wrap:anywhere]">
      {author.name} ({author.rollNo})
    </span>
  )
}
