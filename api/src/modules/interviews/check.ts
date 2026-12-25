import { MAX_LINE, type InterviewProblem, type InterviewReview, type ReviewedQuestion } from '@shared/contracts/interviews'
import { wordsIn } from '../feedback/check'
import type { SoFar } from './instructions'
import type { ReviewReply } from './reply'

/* What the model wrote passes through here before a student sees it. */

const MAX_PROBLEMS = 3
const MAX_WORKS = 2
const MAX_REMARK = 200

const FIRST_WORD = /^\W*(push|move)\b[\s:.,*–—-]*(?=[^\s:.,*–—-])/i
/** Enough to tell that there is no first word: the model has started to talk. */
const ENOUGH = 24

export type Said = { push: boolean; line: string }

/**
 * Reads the first word, which never reaches the student, and gives a follow-up piece by piece. The remark after
 * MOVE comes back whole in `line`, because it is checked first. Without a first word we move on, and drop the rest.
 */
export async function* readTurn<T>(pieces: AsyncGenerator<string, T>, mayPush: boolean): AsyncGenerator<string, Said & { end: T }> {
  let raw = ''
  let push: boolean | null = null
  let sent = ''
  let usable = true
  try {
    for (;;) {
      const { done, value } = await pieces.next()
      if (!done) raw += value
      if (push === null) {
        const word = FIRST_WORD.exec(raw)
        if (word) {
          raw = raw.slice(word[0].length)
          const wants = word[1].toLowerCase() === 'push'
          push = wants && mayPush
          // Its question can't stand before ours.
          usable = push === wants
        } else if (done || raw.trim().length > ENOUGH) {
          push = usable = false
        }
      }
      // What the model adds below its line is a note to itself.
      const line = spoken(raw).slice(0, MAX_LINE)
      if (push && line.length > sent.length) {
        yield line.slice(sent.length)
        sent = line
      }
      if (done) return { push: push!, line: push ? sent.trim() : usable ? remark(line) : '', end: value }
    }
  } finally {
    await pieces.return(undefined as never)
  }
}

/** The first line, or up to the line with the question if the first has none. */
function spoken(raw: string) {
  const all = raw.split('\n')
  const asks = all.findIndex((line) => line.includes('?'))
  return asks > 0 ? all.slice(0, asks + 1).filter((line) => line.trim()).join(' ') : all[0]
}

/** Nothing if it asks something, since our own question comes right after it. */
const remark = (line: string) => (line.includes('?') || line.length > MAX_REMARK ? '' : line.trim())

type State = ReviewedQuestion['state']
const COUNTED = '(?: of)?(?: the| your| these)?(?: two| three| four| five| \\d)?(?: main)? (?:answers?|questions?|are|were|is|was|hold|held|needs?)\\b'
const COUNTS_ALL = new RegExp(`\\b(?:all|both|every|each|neither|none)${COUNTED}`, 'i')
const COUNTS_SOME = new RegExp(`\\b(?:one|two|three|four|most|half|\\d)(?: out)? of${COUNTED}`, 'i')
const SAYS: Record<State, [one: string, more: string]> = {
  good: ['is good', 'are good'],
  'needs work': ['needs work', 'need work'],
  missing: ['is missing', 'are missing'],
}

/** The model has said “two of the three were wrong” above three wrong answers, so where it counts them, we do. */
function countedRight(standing: string, states: State[]): string {
  const isSame = states.every((state) => state === states[0])
  if (states.length === 1 || !(COUNTS_SOME.test(standing) || (COUNTS_ALL.test(standing) && !isSame))) return standing
  if (isSame) return `${states.length === 2 ? 'Both' : `All ${states.length}`} of your answers ${SAYS[states[0]][1]}.`
  const parts = (Object.keys(SAYS) as State[]).flatMap((state) => {
    const many = states.filter((each) => each === state).length
    return many ? [`${many} ${SAYS[state][many === 1 ? 0 : 1]}`] : []
  })
  return `Of your ${states.length} answers, ${new Intl.ListFormat('en-GB').format(parts)}.`
}

/** Null when nothing the model said about the answers holds up. */
export function toReview({ questions, path, exchanges }: SoFar, reply: ReviewReply): InterviewReview | null {
  const answersTo = (number: number) => exchanges.filter((_, at) => path[at] === number).map(({ answer }) => answer)
  const find = (answers: string[], quote: string) => answers.reduce<string | null>((found, answer) => found ?? wordsIn(answer, quote), null)
  const known = [...exchanges.flatMap(({ asked, answer }) => [asked, answer]), ...questions.map(({ text }) => text)]
  /** Without quotation marks, words that nobody said are only a description of them. */
  const honest = (text: string) => text.replace(/[“"]([^“”"]+)[”"]/g, (whole, words: string) => (find(known, words) ? whole : words))

  let dropped = 0
  const asked = [...new Set(path.slice(0, exchanges.length))]
  const reviewed = asked.map((number) => {
    const { state, problems } = reply.questions[`question${number}`]
    const kept: InterviewProblem[] = []
    for (const { quote, wrong, why, fix } of problems) {
      const words = quote ? find(answersTo(number), quote) : null
      if (quote && !words) dropped++
      else if (!kept.some((problem) => words && problem.quote === words)) kept.push({ quote: words, wrong: honest(wrong), why: honest(why), fix })
    }
    const { text, notes } = questions[number - 1]
    return {
      question: number,
      text,
      state: state === 'missing' ? ('missing' as const) : state === 'weak' || kept.length > 1 ? ('needs work' as const) : ('good' as const),
      problems: kept.slice(0, MAX_PROBLEMS),
      goodAnswer: notes.answer,
    }
  })
  if (dropped && !reviewed.some(({ problems }) => problems.length)) return null

  const faulted = reviewed.flatMap(({ problems }) => problems.flatMap(({ quote }) => quote ?? []))
  // Most replies open with these words of our instructions.
  const standing = honest(reply.standing).replace(/^what decided it: *(.)/i, (_, first: string) => first.toUpperCase())
  return {
    standing: countedRight(standing, reviewed.map(({ state }) => state)),
    questions: reviewed,
    works: reply.works
      .flatMap(({ question, quote, why }) => {
        const number = [question, ...asked].find((n) => find(answersTo(n), quote))
        const words = number && find(answersTo(number), quote)
        // The same words can't be what worked and what is wrong.
        return words && !faulted.some((fault) => fault.includes(words)) ? [{ question: number, quote: words, why: honest(why) }] : []
      })
      .slice(0, MAX_WORKS),
    next: honest(reply.next),
  }
}
