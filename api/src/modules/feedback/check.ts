import { CASE_PARTS, type CaseFeedback, type FeedbackProblem } from '@shared/contracts/feedback'
import type { CaseKind } from '@/data/cases'
import type { Reply } from './reply'
import { amount, checkSum, correctSums, workedSum, type CheckedSum } from './sums'

/* Turns what the model sent into what the student sees. Words and sums the model got wrong stop here. */

const MAX_PROBLEMS = 6
const MAX_WRONG_SUMS = 3
const MAX_WORKS = 2
const CONCLUSIONS = ['answer', 'recommendation', 'decision']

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

/** `leadsTo` is what the student concludes from it, in their words. */
type WrongSum = { quote: string; sum: CheckedSum; leadsTo: string | null }

function wrongSums(reply: Reply, answer: string): WrongSum[] {
  const found = new Map<string, WrongSum>()
  for (const { quote, sum, says, leadsTo } of reply.sums) {
    const words = wordsIn(answer, quote)
    const checked = checkSum(sum, says, answer)
    if (!words || !checked || checked.right) continue
    // In "220 x 60 = 13,200 - 6,000 = 7,200" the model may take the last number for the result of the first sum.
    if (wordsIn(words, checked.value.toLocaleString('en-IN'))) continue
    const conclusion = wordsIn(answer, leadsTo)
    found.set(checked.shown, { quote: words, sum: checked, leadsTo: conclusion && !words.includes(conclusion) ? conclusion : null })
  }
  return [...found.values()]
}

/** How many times too large or too small. */
const timesOff = ({ value, stated }: CheckedSum) => {
  const ratio = Math.abs(stated / value)
  return ratio === 0 || value === 0 || stated * value < 0 ? Infinity : Math.max(ratio, 1 / ratio)
}

function asProblem({ quote, sum, leadsTo }: WrongSum): FeedbackProblem {
  const right = amount(sum.value)
  return {
    part: 'sums',
    quote,
    wrong: `${sum.shown} comes to ${right}, not ${amount(sum.stated)}.`,
    why: 'An interviewer works the sums out along with you, and every later line that uses this one is off too.',
    fix: `Write ${right} here and redo each line that uses it.${leadsTo ? ` Then see whether “${leadsTo}” still holds.` : ''}`,
    sum: workedSum(sum.shown),
  }
}

/** Null when nothing the model said about the answer holds up. */
export function toFeedback(kind: CaseKind, caseText: string, answer: string, reply: Reply): CaseFeedback | null {
  /** Without quotation marks, words the student never wrote are only a description of theirs. */
  const honest = (text: string) =>
    correctSums(text).replace(/[“"]([^“”"]+)[”"]/g, (whole, words: string) =>
      wordsIn(answer, words) || wordsIn(caseText, words) ? whole : words,
    )
  const labels = CASE_PARTS[kind]
  const { standing, next } = reply

  const kept: FeedbackProblem[] = []
  for (const { part, quote, wrong, why, fix, sum } of reply.problems) {
    const words = quote ? wordsIn(answer, quote) : null
    // A sum that is there is for `checkSum` to judge, not for the model.
    if (quote && (!words || part === 'sums')) continue
    if (kept.some((problem) => problem.part === part && problem.quote === words)) continue
    kept.push({ part, quote: words, wrong: honest(wrong), why: honest(why), fix: correctSums(fix), sum: sum ? workedSum(sum) : null })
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

  const wrong = wrongSums(reply, answer).sort((a, b) => timesOff(b.sum) - timesOff(a.sum))
  if (reply.problems.length && !kept.length && !wrong.length) return null
  const shown = wrong.slice(0, MAX_WRONG_SUMS)
  const isBig = ({ sum }: WrongSum) => timesOff(sum) >= 1.1
  const problems = [
    ...shown.filter(isBig).map(asProblem),
    ...kept,
    ...shown.filter((one) => !isBig(one)).map(asProblem),
  ].slice(0, MAX_PROBLEMS)

  const count = wrong.length
  const anyRight = reply.sums.some(({ sum, says }) => checkSum(sum, says, answer)?.right)
  const stateOf = (id: string): CaseFeedback['parts'][number]['state'] => {
    const said = reply.parts[id]
    if (id === 'sums' && !reply.sums.length) return 'missing'
    if (id === 'sums' && count) return 'needs work'
    if (problems.some(({ part }) => part === id)) return said === 'missing' ? 'missing' : 'needs work'
    if (id === 'sums' && anyRight) return 'good'
    if (said === 'good' && CONCLUSIONS.includes(id) && wrong.some(({ sum, leadsTo }) => leadsTo && timesOff(sum) >= 1.5)) return 'needs work'
    return said === 'weak' ? 'needs work' : said
  }

  const sumsWrong = count ? ` ${count === 1 ? 'One of your sums is' : `${count} of your sums are`} wrong.` : ''
  return {
    standing: `${honest(standing)}${sumsWrong}`,
    parts: labels.map((part) => ({ ...part, state: stateOf(part.id) })),
    problems,
    works: reply.works
      .flatMap(({ quote, why }) => {
        const words = wordsIn(answer, quote)
        return words ? [{ quote: words, why: honest(why) }] : []
      })
      .slice(0, MAX_WORKS),
    next: correctSums(next),
  }
}
