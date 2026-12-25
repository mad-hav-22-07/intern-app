import { messageOf, type Reply } from '../../api/test/claude'

type Whole = { status?: number; body: object; wait: number }

const STAND_IN = 'This comes from the stand-in on this laptop, which can’t judge an answer.'
const busy: Whole = { status: 529, body: { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }, wait: 500 }

export const isInterview = (asked: string) => /^The round (?:is|was) “/.test(asked)

/** A review is refused once, so that asking again brings it. */
const refusedOnce = new Set<string>()

const answersIn = (asked: string) => [...asked.matchAll(/<candidate>([^]*?)<\/candidate>/g)].map(([, text]) => text)
const shortly = (text: string) => text.split('\n').find((line) => line.trim())!.trim().slice(0, 60).trim()

/** The interviewer's next line or a hint. It follows up once on each question, unless the answer says otherwise. */
export function interviewLine(asked: string): { reply?: Reply; refused?: Whole; wait?: number } {
  const answer = answersIn(asked).at(-1) ?? ''
  const said = (text: string): Reply => ({ text: text.split(/(?<= )/) })
  if (asked.endsWith('Write the hint for it.')) return { reply: said('A real hint names one smaller thing here to think about first, and leaves the work to you.') }
  if (answer.includes('[busy]')) return { refused: busy }
  if (answer.includes('[declined]')) return { reply: { stop: 'refusal' } }
  if (answer.includes('[cut off]')) return { reply: { text: ['PUSH\nYou said that ', 'it is'], stop: 'max_tokens' } }
  const wait = answer.includes('[slow]') ? 60_000 : 900
  const used = Number(/question so far: (\d)/.exec(asked)?.[1])
  const pushes = !asked.includes('No follow-ups are left') && (answer.includes('[push]') || (used === 0 && !/\[(move|good)\]/.test(answer)))
  return {
    wait,
    reply: said(pushes ? `PUSH\nYou said “${shortly(answer)}”. A real interviewer pushes on its weakest point here. What makes you sure of it?` : 'MOVE\nFine, let’s go on.'),
  }
}

/** A review of a real length and shape. Only its quotes are about what was written. */
export function interviewReviewOn(asked: string): Whole {
  const all = answersIn(asked).join('\n')
  if (all.includes('[busy review]') && !refusedOnce.has(asked)) {
    refusedOnce.add(asked)
    return busy
  }
  if (all.includes('[slow review]')) return { body: messageOf(''), wait: 60_000 }
  const parts = asked.split(/^QUESTION (?=\d+$)/m).slice(1)
  const good = (answer: string) => answer.includes('[good]')
  const questions = Object.fromEntries(
    parts.map((part) => {
      const answers = answersIn(part)
      const problem = (quote: string) => ({
        quote,
        wrong: quote ? `${STAND_IN} A real review says here what is wrong with your words above.` : `${STAND_IN} A real review names here something that you left out.`,
        why: 'One sentence here says why an interviewer would mind.',
        fix: 'One or two sentences here give the step, the number or the fact to say instead.',
      })
      const state = good(answers[0]) ? 'good' : answers[0].length < 25 ? 'missing' : 'weak'
      return [`question${parseInt(part)}`, { ended: '', state, problems: state === 'good' ? [] : [problem(shortly(answers.at(-1)!)), problem('')] }]
    }),
  )
  const best = parts.find((part) => good(answersIn(part)[0]))
  const works = best ? [{ question: parseInt(best), quote: shortly(answersIn(best)[0]), why: `${STAND_IN} A real review says here what this does well.` }] : []
  const standing = `${STAND_IN} A real review says here how the interview went.`
  return { body: messageOf(JSON.stringify({ questions, works, standing, next: 'One sentence here names the one thing to practise next, and how.' })), wait: 2500 }
}
