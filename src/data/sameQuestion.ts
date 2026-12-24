import { STUDY_TRACKS } from './quant'
import { QUESTION_BANK } from './questionBank'

const idsByUrl = new Map<string, string[]>()
const idsById = new Map<string, string[]>()

for (const list of [QUESTION_BANK, ...STUDY_TRACKS.map((t) => t.groups.flatMap((g) => g.items))]) {
  const inList = new Map<string, string[]>()
  for (const { id, url } of list) if (url) inList.set(url, [...(inList.get(url) ?? []), id])

  for (const [url, [id, ...others]] of inList) {
    // A page listed twice in one list isn't a question, such as the page that all of a course's lectures share.
    if (others.length) continue
    const ids = idsByUrl.get(url) ?? []
    if (!ids.includes(id)) ids.push(id)
    idsByUrl.set(url, ids)
    idsById.set(id, ids)
  }
}

/** Every id that one question has across the question bank and the trackers. */
export const copiesOf = (id: string) => idsById.get(id) ?? [id]
