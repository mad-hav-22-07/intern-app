import type { ForumComment, ForumPost } from '@shared/contracts/forum'

/** Who wrote it. The server sends no author at all for anonymous posts. */
export function byline({ author, isMine }: Pick<ForumPost | ForumComment, 'author' | 'isMine'>): string {
  if (isMine) return author ? 'You' : 'You, anonymously'
  return author ? `${author.name} (${author.rollNo})` : 'Anonymous'
}
