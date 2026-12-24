import type { ForumComment, ForumPost } from '@shared/contracts/forum'

/** Who wrote it. The server sends no author at all for anonymous posts. */
export function Byline({ item }: { item: Pick<ForumPost | ForumComment, 'author' | 'isMine'> }) {
  return (
    <span className="[overflow-wrap:anywhere]">
      {item.author ? `${item.author.name} (${item.author.rollNo})` : 'Anonymous'}
      {item.isMine && ', you'}
    </span>
  )
}
