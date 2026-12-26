import { CASE_PARTS, type CaseFeedback, type CheckedKind, type FeedbackInput, type FeedbackProblem } from '@shared/contracts/feedback'
import type { Reply } from './reply'
import { carriedOn, checkSum, correctSums, isNumberIn, numbersNotIn, plainlyWrong, solve, workedSum, type CheckedSum } from './sums'

/* Turns what the model sent into what the student sees. Words and sums the model got wrong stop here. */

const MAX_PROBLEMS = 6
const MAX_WRONG_SUMS = 3
const MAX_WORKS = 2
const MAX_CARRIED = 4
/** A corrected sum may bring in this many numbers that the student doesn't have. With more, it is our work, not theirs. */
const MAX_NEW_NUMBERS = 2
const BIG_SLIP = 1.1
/** How many times off a sum must be before what follows from it is off too. Advice survives more than a figure does. */
const CONCLUSIONS: Record<string, number> = { answer: BIG_SLIP, recommendation: 1.5, decision: 1.5 }

/** Only letters and digits, each with its place in the text, so that quotes, spaces and signs may differ. */
function plain(text: string): { letters: string[]; places: number[] } {
  const letters: string[] = []
  const places: number[] = []
  // A lone x is a multiplication sign, and the model may write it as * or ×.
  const line = text.replace(/(?<![\p{L}])[xX](?![\p{L}])/gu, ' ')
  for (const { 0: letter, index } of line.matchAll(/[\p{L}\p{M}\p{N}]/gu)) {
    letters.push(letter.toLowerCase())
    places.push(index)
  }
  return { letters, places }
}

/** The student's own words, as typed. Null if they never wrote them. */
export function wordsIn(answer: string, quote: string): string | null {
  const wanted = plain(quote).letters
  const { letters, places } = plain(answer)
  if (!wanted.length) return null
  const isLetter = (at: number) => /[\p{L}\p{N}]/u.test(answer[at] ?? '')
  for (let start = 0; start + wanted.length <= letters.length; start++) {
    if (!wanted.every((letter, i) => letter === letters[start + i])) continue
    const from = places[start]
    const last = places[start + wanted.length - 1]
    const to = last + letters[start + wanted.length - 1].length
    // "40%" is not in "1,40,000", but a long quote may stop inside a word.
    const cutsIn = isLetter(from - 1) || isLetter(to) || /\d[,.]$/.test(answer.slice(0, from)) || /^[,.]\d/.test(answer.slice(to))
    if (cutsIn && wanted.length < 12) continue
    const end = to + (/^\s?[%)]/.exec(answer.slice(to))?.[0].length ?? 0)
    return answer.slice(/[₹(]/.test(answer[from - 1] ?? '') ? from - 1 : from, end)
  }
  return null
}

type WrongSum = {
  quote: string
  sum: CheckedSum
  /** What the student concludes from it, in their words. */
  leadsTo: string | null
  /** Their later sums with this one put right, and whether these replace `leadsTo`. */
  then: string[]
  replaced: boolean
}

function wrongSums(reply: Reply, caseText: string, answer: string): WrongSum[] {
  const checked = reply.sums.map((one) => ({ ...one, words: wordsIn(answer, one.quote), result: checkSum(one.sum, one.says, answer) }))
  const found = new Map<string, WrongSum & { at: number }>()
  checked.forEach(({ words, result, leadsTo }, at) => {
    if (!words || !result || result.right) return
    // In "220 x 60 = 13,200 - 6,000 = 7,200" the model may take the last number for the result of the first sum.
    if (wordsIn(words, result.value.toLocaleString('en-IN'))) return
    const conclusion = wordsIn(answer, leadsTo)
    found.set(result.shown, { at, quote: words, sum: result, leadsTo: conclusion && !words.includes(conclusion) ? conclusion : null, then: [], replaced: false })
  })
  for (const { quote, result } of plainlyWrong(answer, caseText)) {
    const words = wordsIn(answer, quote)
    const isKnown = checked.some((one) => one.result?.value === result.value && one.result.stated === result.stated)
    if (words && !isKnown) found.set(result.shown, { at: checked.length, quote: words, sum: result, leadsTo: null, then: [], replaced: false })
  }
  const wrong = [...found.values()]
  // With two wrong sums, a line could need both. A small or earlier number may only happen to look like the result.
  if (wrong.length === 1) {
    const [{ at, quote, sum }] = wrong
    const before = `${caseText}\n${answer.slice(0, answer.indexOf(quote))}`
    if (sum.stated >= 100 && !isNumberIn(before, sum.stated)) {
      const later = checked.slice(at + 1).flatMap(({ sum, result }) => (result?.right ? [{ sum, stated: result.stated }] : []))
      const { lines, was } = carriedOn(sum, later)
      wrong[0].then = lines
      wrong[0].replaced = lines.length > 0 && was.some((number) => isNumberIn(wrong[0].leadsTo ?? '', number))
    }
  }
  return wrong
}

/** How many times too large or too small. */
const timesOff = ({ value, stated }: CheckedSum) => {
  const ratio = Math.abs(stated / value)
  return ratio === 0 || value === 0 || stated * value < 0 ? Infinity : Math.max(ratio, 1 / ratio)
}

/** Whether a text of the model says that this sum is wrong, by giving both results. */
const tells = (text: string, { value, stated, result }: CheckedSum) =>
  isNumberIn(text, Math.abs(stated)) && (isNumberIn(text, Math.abs(value)) || text.includes(result))

/** Whether anything we know of comes after it. */
const isUsed = ({ leadsTo, then }: WrongSum) => Boolean(leadsTo || then.length)

function asProblem(one: WrongSum): FeedbackProblem {
  const { quote, sum, leadsTo, then, replaced } = one
  const redo = then.length ? `With it, ${then.slice(-MAX_CARRIED).join(', then ')}.` : 'Redo any line that uses it.'
  return {
    part: 'sums',
    quote,
    wrong: `${sum.shown} comes to ${sum.result}, not ${sum.said}.`,
    why: `An interviewer works the sums out along with you, and ${isUsed(one) ? 'what you build on this one is off too' : 'one wrong result makes them doubt the others'}.`,
    fix: `Write ${sum.result} here. ${redo}${leadsTo && !replaced ? ` Then see whether “${leadsTo}” still holds.` : ''}`,
    // `wrong` shows it already.
    sum: null,
  }
}

/** Null when nothing the model said about the answer holds up. */
export function toFeedback(
  kind: CheckedKind,
  caseText: string,
  { answer, solutionOpened }: Pick<FeedbackInput, 'answer' | 'solutionOpened'>,
  reply: Reply,
): CaseFeedback | null {
  /** Without quotation marks, words the student never wrote are only a description of theirs. */
  const honest = (text: string) =>
    correctSums(text).replace(/[“"]([^“”"]+)[”"]/g, (whole, words: string) =>
      wordsIn(answer, words) || wordsIn(caseText, words) ? whole : words,
    )
  const { standing, next } = reply
  const wrongOnes = wrongSums(reply, caseText, answer).sort((a, b) => timesOff(b.sum) - timesOff(a.sum))
  // A short case gives no figures, so an answer without a sum has left nothing out.
  const needsNoSums = kind === 'Short case' && !reply.sums.length && !wrongOnes.length
  const labels = CASE_PARTS[kind].filter(({ id }) => id !== 'sums' || !needsNoSums)

  const kept: FeedbackProblem[] = []
  /** Parts that the model marked down for a wrong sum, which is a problem of its own already. */
  const forASum = new Set<string>()
  for (const { part, quote, wrong, why, fix, sum } of reply.problems) {
    const words = quote ? wordsIn(answer, quote) : null
    // A sum that is there is for `checkSum` to judge, not for the model.
    if (quote && (!words || part === 'sums')) continue
    if (part === 'sums' && needsNoSums) continue
    if (kept.some((problem) => problem.part === part && problem.quote === words)) continue
    const corrected = solve(sum)
    // The model may tell a wrong sum again as another problem.
    if (wrongOnes.some((one) => one.sum.value === corrected?.value || tells(wrong, one.sum))) {
      forASum.add(part)
      continue
    }
    const givesAway = corrected && !solutionOpened && numbersNotIn(answer, corrected) > MAX_NEW_NUMBERS
    kept.push({ part, quote: words, wrong: honest(wrong), why: honest(why), fix: correctSums(fix), sum: givesAway ? null : workedSum(sum) })
  }

  if (reply.attempt !== 'real') {
    return {
      standing: honest(standing),
      parts: labels.map((part) => ({ ...part, state: 'missing' })),
      problems: kept.slice(0, 1),
      works: [],
      next: correctSums(next),
    }
  }

  if (reply.problems.length && !kept.length && !wrongOnes.length) return null
  const shown = wrongOnes.slice(0, MAX_WRONG_SUMS)
  const isBig = ({ sum }: WrongSum) => timesOff(sum) >= BIG_SLIP
  const problems = [
    ...shown.filter(isBig).map(asProblem),
    ...kept,
    ...shown.filter((one) => !isBig(one)).map(asProblem),
  ].slice(0, MAX_PROBLEMS)

  const count = wrongOnes.length
  const anyRight = reply.sums.some(({ sum, says }) => checkSum(sum, says, answer)?.right)
  const stateOf = (id: string): CaseFeedback['parts'][number]['state'] => {
    const said = forASum.has(id) ? 'good' : reply.parts[id]
    if (id === 'sums' && count) return 'needs work'
    if (id === 'sums' && !reply.sums.length) return 'missing'
    const about = problems.filter(({ part }) => part === id)
    // Words that are quoted are there, however weak they are.
    if (about.length) return said === 'missing' && !about.some(({ quote }) => quote) ? 'missing' : 'needs work'
    if (id === 'sums' && anyRight) return 'good'
    const slip = CONCLUSIONS[id]
    if (said === 'good' && slip && wrongOnes.some(({ sum, leadsTo }) => leadsTo && timesOff(sum) >= slip)) return 'needs work'
    return said === 'weak' ? 'needs work' : said
  }

  const changes = wrongOnes.some((one) => isBig(one) && isUsed(one)) ? ', and later lines change with it' : ''
  const isTold = count === 1 && tells(standing, wrongOnes[0].sum)
  const sumsWrong = count === 0 || isTold ? '' : count === 1 ? ` One of your sums is wrong${changes}.` : ` ${count} of your sums are wrong.`
  return {
    standing: `${honest(standing)}${sumsWrong}`,
    parts: labels.map((part) => ({ ...part, state: stateOf(part.id) })),
    problems,
    works: reply.works
      .flatMap(({ quote, why }) => {
        const words = wordsIn(answer, quote)
        const alsoAProblem = words && problems.some((one) => one.quote && (one.quote.includes(words) || words.includes(one.quote)))
        return words && !alsoAProblem ? [{ quote: words, why: honest(why) }] : []
      })
      .slice(0, MAX_WORKS),
    next: correctSums(next),
  }
}
