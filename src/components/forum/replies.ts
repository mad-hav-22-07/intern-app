import type { ForumComment } from '@shared/contracts/forum'

export type CommentSort = 'best' | 'new' | 'old'
export type CommentNode = ForumComment & { replies: CommentNode[] }

/**
 * Nests replies under their parents. "Best" ranks by `ranks` rather than the live score, so
 * a new vote never moves a comment someone is reading or replying to.
 */
export function nestComments(
  comments: ForumComment[],
  sort: CommentSort,
  acceptedId: string | null,
  ranks: Map<string, number>,
): CommentNode[] {
  const nodes = new Map<string, CommentNode>(comments.map((c) => [c.id, { ...c, replies: [] }]))
  const roots: CommentNode[] = []
  for (const node of nodes.values()) {
    const siblings = (node.parentId && nodes.get(node.parentId)?.replies) || roots
    siblings.push(node)
  }

  const age = (c: CommentNode) => Date.parse(c.createdAt)
  const rank = (c: CommentNode) => ranks.get(c.id) ?? c.score
  const compare = {
    best: (a: CommentNode, b: CommentNode) => rank(b) - rank(a) || age(a) - age(b),
    new: (a: CommentNode, b: CommentNode) => age(b) - age(a),
    old: (a: CommentNode, b: CommentNode) => age(a) - age(b),
  }[sort]
  for (const node of nodes.values()) node.replies.sort(compare)
  return roots.sort((a, b) => Number(b.id === acceptedId) - Number(a.id === acceptedId) || compare(a, b))
}

export const countReplies = (c: CommentNode): number => c.replies.reduce((n, r) => n + 1 + countReplies(r), 0)
