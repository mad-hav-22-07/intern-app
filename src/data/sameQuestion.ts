import { STUDY_TRACKS } from './quant'
import { QUESTION_BANK } from './questionBank'

const idsByUrl = new Map<string, string[]>()
const idsById = new Map<string, string[]>()

for (const { id, url } of [...QUESTION_BANK, ...STUDY_TRACKS.flatMap((t) => t.groups.flatMap((g) => g.items))]) {
  // Only LeetCode gives every question its own page. Lectures of one course share a link.
  if (!url?.startsWith('https://leetcode.com/problems/')) continue
  const ids = idsByUrl.get(url) ?? []
  ids.push(id)
  idsByUrl.set(url, ids)
  idsById.set(id, ids)
}

/** Every id that one question has across the question bank and the trackers. */
export const copiesOf = (id: string) => idsById.get(id) ?? [id]
