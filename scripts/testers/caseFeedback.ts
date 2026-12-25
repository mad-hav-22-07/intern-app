import { CASES } from '../../src/data/cases'
import { CASE_PARTS } from '../../shared/contracts/feedback'
import { messageOf } from '../../api/test/claude'

/** Words in an answer that bring one kind of reply. The page has to deal with each. */
const ON_REQUEST: Record<string, () => { status?: number; body: object; wait?: number }> = {
  '[busy]': () => ({ status: 529, body: { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } } }),
  '[cut off]': () => ({ body: messageOf('{"standing":"You', 'max_tokens') }),
  '[declined]': () => ({ body: messageOf('', 'refusal') }),
  '[slow]': () => ({ body: messageOf(''), wait: 60_000 }),
}

const STAND_IN = 'This comes from the stand-in on this laptop, which can’t judge an answer.'

/** Feedback of a real length and shape on any answer. Only its quotes and its sums are about what was written. */
export function feedbackOn(asked: string): { status?: number; body: object; wait: number } {
  const answer = asked.slice(asked.indexOf('<student_answer>') + 16, asked.lastIndexOf('</student_answer>')).trim()
  for (const [words, reply] of Object.entries(ON_REQUEST)) if (answer.includes(words)) return { wait: 500, ...reply() }

  const { kind } = CASES.find((c) => asked.startsWith(`<case>\n${c.title}. `))!
  const ids = CASE_PARTS[kind].map((part) => part.id)
  const lines = answer.split('\n').map((line) => line.trim()).filter((line) => line.length > 3)
  if (!lines.length) lines.push(answer)
  const good = answer.includes('[good]')
  const empty = !good && answer.length < 25
  const sums = [...answer.matchAll(/((?:₹?[\d.,]+%?(?: (?:lakh|crore))?\s*[-+*/x×÷−]\s*)+₹?[\d.,]+%?(?: (?:lakh|crore))?)\s*=\s*(₹?[\d.,]*\d(?: (?:lakh|crore))?)/g)].map(
    ([quote, sum, says]) => ({ quote, sum, says, leadsTo: lines.at(-1)!.slice(0, 60) }),
  )
  const problem = (part: string, quote: string, sum = '') => ({
    part,
    quote,
    wrong: quote ? `${STAND_IN} A real check says here what is wrong with your words above, in one or two sentences.` : `${STAND_IN} A real check names here something that your answer leaves out.`,
    why: 'One sentence here says why an interviewer would mind, and what it does to your result.',
    fix: 'One or two sentences here give the step, the figure or the sentence to write instead, inside your own method.',
    sum,
  })
  const reply = {
    attempt: empty ? 'empty' : 'real',
    sums,
    problems: good || empty ? [] : [problem(ids[0], lines[0].slice(0, 90)), problem(ids[1], lines.at(-1)!.slice(0, 90), '10,000 * 40% * 1.5'), problem(ids[4], '')],
    works: good ? [{ quote: lines[0].slice(0, 90), why: `${STAND_IN} A real check says here what this line does well.` }] : [],
    parts: Object.fromEntries(ids.map((id, i) => [id, good ? 'good' : i === 4 ? 'missing' : i < 2 ? 'weak' : 'good'])),
    standing: empty ? 'There is no idea here to check yet.' : `${STAND_IN} A real check says here where your answer stands.`,
    next: 'One sentence here names the first thing to do next time.',
  }
  return { body: messageOf(JSON.stringify(reply)), wait: 2500 }
}
