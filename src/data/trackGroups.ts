import type { TrackGroup } from './quant'

/** `[page, title]`, with an id at the end where the page is too long to be one. */
type Row = [page: string, title: string, id?: string]

/**
 * Groups for a list where every item has a page of its own. The id comes from the page, not the position,
 * so adding or moving an item never changes another one's.
 */
export function trackGroups(
  prefix: string,
  urlOf: (page: string) => string,
  sections: { title: string; note?: string; rows: Row[] }[],
): TrackGroup[] {
  let n = 0
  return sections.map(({ title, note, rows }) => ({
    id: `${prefix}-${title}`,
    title,
    note,
    layout: 'list',
    items: rows.map(([page, name, id = page.replace('/', '-')]) => ({
      id: `${prefix}-${id}`,
      label: String(++n),
      title: name,
      url: urlOf(page),
    })),
  }))
}
