/** Where the words of problem `n` stand in the answer. */
export type Mark = { n: number; from: number; to: number }

/** Problems about words that are gone, or that were never there, get no mark. */
export function marksIn(answer: string, quotes: (string | null)[]): Mark[] {
  return quotes.flatMap((quote, i) => {
    const from = quote ? answer.indexOf(quote) : -1
    return from < 0 ? [] : [{ n: i + 1, from, to: from + quote!.length }]
  })
}

/** The answer cut wherever a mark starts or ends, because marks can overlap. `starts` are the problems that begin there. */
export function piecesOf(answer: string, marks: Mark[]): { text: string; marked: boolean; starts: number[] }[] {
  const cuts = [...new Set([0, answer.length, ...marks.flatMap(({ from, to }) => [from, to])])].sort((a, b) => a - b)
  return cuts.slice(0, -1).map((at, i) => ({
    text: answer.slice(at, cuts[i + 1]),
    marked: marks.some(({ from, to }) => from <= at && at < to),
    starts: marks.filter(({ from }) => from === at).map(({ n }) => n),
  }))
}
