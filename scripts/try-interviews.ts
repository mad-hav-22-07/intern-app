// Has Claude write the interviewer's next line, a hint or a review for conversations in a file, through the API's own
// code, and prints each with what to look for, its time, its tokens and its cost:
//   npm run try:interviews -- conversations.json
// It needs ANTHROPIC_API_KEY in .env.local. Each request costs about a tenth of a US cent of that account's credits.
//
// Several files, or only some of them:  npm run try:interviews -- a.json b.json a-strong-dsa
// Only write the requests to a file:    npm run try:interviews -- a.json --write requests.json
// Put replies to them through our checks: npm run try:interviews -- a.json --replies replies.json
//
// A conversation is { id, roundId, next, conversation: [{ by, text }], truth }. `next` is `turn`, `hint` or `review`.
import { readFileSync, writeFileSync } from 'node:fs'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { PROJECT_QUESTIONS } from '../src/data/projectQuestions'
import type { InterviewExchange } from '../shared/contracts/interviews'
import type { Prompt, Usage } from '../api/src/ai/claude'
import { AiFailure } from '../api/src/ai/failure'
import { claudeKey } from '../api/src/ai/key'
import { readTurn } from '../api/src/modules/interviews/check'
import { claudeInterviewer, type Interviewer } from '../api/src/modules/interviews/claude'
import { promptForHint, promptForReview, promptForTurn, type SoFar } from '../api/src/modules/interviews/instructions'
import { drawQuestions, questionsById, roundFor, type Question } from '../api/src/modules/interviews/questions'
import { reviewShape } from '../api/src/modules/interviews/reply'
import { hintFrom, mayFollowUp, reviewOf } from '../api/src/modules/interviews/service'

type Talk = {
  id: string
  roundId: string
  next: 'turn' | 'hint' | 'review'
  /** `question` is only needed where a line asks our next question in quite other words. */
  conversation: { by: 'interviewer' | 'student'; text: string; question?: number }[]
  /** What a person says about it. It is only printed, never sent. */
  truth: unknown
}

const wordsOf = (text: string) => new Set(text.toLowerCase().match(/[a-z0-9%]+/g))
/** Whether a line asks this question, even in slightly other words. */
function asks(line: string, { text }: Question): boolean {
  const said = wordsOf(line)
  const wanted = [...wordsOf(text)]
  return wanted.filter((word) => said.has(word)).length >= 0.6 * wanted.length
}

const projectQuestions = questionsById(
  Object.entries(PROJECT_QUESTIONS).flatMap(([group, questions]) => questions.map((_, at) => `projects-${group}-${at + 1}`)),
)!

function questionsOf({ roundId, conversation }: Talk): Question[] {
  if (roundId !== 'projects') return drawQuestions(roundId, 'sde', [])
  const lines = conversation.filter(({ by }) => by === 'interviewer').map(({ text }) => text)
  const asked = lines.flatMap((line) => projectQuestions.find((question) => asks(line, question)) ?? [])
  return [...new Set([...asked, ...projectQuestions])].slice(0, 5)
}

/** The conversation as the API would get it, with the question each line belongs to. */
function sofarOf(talk: Talk): { sofar: SoFar; waiting: string } {
  const round = roundFor(talk.roundId)
  if (!round) throw new Error(`${talk.id}: there is no round ${talk.roundId}`)
  const questions = questionsOf(talk)
  const path: number[] = []
  const exchanges: InterviewExchange[] = []
  let waiting = ''
  for (const { by, text, question } of talk.conversation) {
    if (by === 'student') exchanges.push({ asked: waiting, hint: null, answer: text })
    else {
      const now = path.at(-1) ?? 0
      const movesOn = !mayFollowUp(path) || (questions[now] && asks(text, questions[now]))
      path.push(question ?? (now === 0 || movesOn ? now + 1 : now))
      waiting = text
    }
  }
  return { sofar: { round, questions, path, exchanges }, waiting }
}

function promptOf({ next }: Talk, sofar: SoFar, waiting: string): Prompt {
  if (next === 'review') return promptForReview(sofar)
  return next === 'hint' ? promptForHint(sofar, waiting) : promptForTurn(sofar)
}

const args = process.argv.slice(2)
const write = args.includes('--write') ? args.splice(args.indexOf('--write'), 2)[1] : undefined
const from = args.includes('--replies') ? args.splice(args.indexOf('--replies'), 2)[1] : undefined
const files = args.filter((arg) => arg.endsWith('.json'))
const ids = args.filter((arg) => !arg.endsWith('.json'))
if (!files.length) throw new Error('Name a file with conversations. The top of scripts/try-interviews.ts shows what goes in it.')
const talks = files
  .flatMap((file) => JSON.parse(readFileSync(file, 'utf8')) as Talk[])
  .filter(({ id }) => !ids.length || ids.includes(id))

if (write) {
  const requests = talks.map((talk) => {
    const { sofar, waiting } = sofarOf(talk)
    const { system, user } = promptOf(talk, sofar, waiting)
    if (talk.next !== 'review') {
      return { id: talk.id, system: `${system}\n\nTHE FORM OF YOUR REPLY\nPlain text, with nothing before or after it. No JSON.`, user }
    }
    // Claude gets the shape in a field of its own. Written out here, so that the file is all another model needs.
    const shape = JSON.stringify(zodOutputFormat(reviewShape([...new Set(sofar.path)])).schema)
    return { id: talk.id, system: `${system}\n\nTHE FORM OF YOUR REPLY\nReply with one JSON value that fits this JSON Schema, and nothing before or after it.\n${shape}`, user }
  })
  writeFileSync(write, JSON.stringify(requests, null, 2))
  for (const talk of talks) console.log(`${talk.id}: the interviewer's lines belong to questions ${sofarOf(talk).sofar.path.join(', ')}`)
  console.log(`${requests.length} requests are in ${write}. Nothing was sent.`)
  process.exit()
}

// Claude Haiku 5.5, in US dollars per million tokens, for requests of up to 100,000 tokens.
const PRICE = { input: 0.1, cacheRead: 0.01, cacheWrite: 0.125, output: 0.5 }
const costOf = (used: Usage) =>
  (used.input * PRICE.input + used.cacheRead * PRICE.cacheRead + used.cacheWrite * PRICE.cacheWrite + used.output * PRICE.output) / 1e6

const key = claudeKey()
if (!key && !from) throw new Error('Put ANTHROPIC_API_KEY in .env.local first. infra/README.md says how to make a key.')

/** Another model's answer to one of our requests, instead of Claude's. */
function answered(reply: unknown): Interviewer {
  const usage: Usage = { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 }
  return {
    ready: async () => true,
    async *say() {
      yield String(reply)
      return usage
    },
    review: async (asked) => ({ reply: reviewShape(asked).parse(reply), usage }),
  }
}
const replies = from && new Map((JSON.parse(readFileSync(from, 'utf8')) as { id: string; reply: unknown }[]).map(({ id, reply }) => [id, reply]))
const interviewerFor = (id: string) => (replies ? answered(replies.get(id)) : claudeInterviewer(key))

async function run({ id, next }: Talk, sofar: SoFar, waiting: string): Promise<{ shown: string; usage: Usage }> {
  const interviewer = interviewerFor(id)
  const signal = AbortSignal.timeout(36_000)
  if (next === 'review') {
    const { value, usage } = await reviewOf(interviewer, sofar, signal)
    return { shown: JSON.stringify(value, null, 2), usage }
  }
  if (next === 'hint') {
    const { value, usage } = await hintFrom(interviewer, sofar, waiting, signal)
    return { shown: `Hint: ${value}`, usage }
  }
  const pieces = readTurn(interviewer.say(promptForTurn(sofar), signal), mayFollowUp(sofar.path))
  for (;;) {
    const { done, value } = await pieces.next()
    if (done) return { shown: `${value.push ? 'Follow-up' : 'Moves on'}: ${value.line || '(no remark)'}`, usage: value.end }
  }
}

let total = 0
let failed = 0
for (const talk of talks) {
  const { sofar, waiting } = sofarOf(talk)
  console.log(`\n--- ${talk.id}, ${talk.roundId}, ${talk.next}`)
  for (const { by, text } of talk.conversation) console.log(`${by}: ${text}`)
  console.log(`\nLook for: ${typeof talk.truth === 'string' ? talk.truth : JSON.stringify(talk.truth, null, 2)}`)
  const started = performance.now()
  try {
    const { shown, usage } = await run(talk, sofar, waiting)
    total += costOf(usage)
    const { input, cacheRead, cacheWrite, output } = usage
    console.log(`\n${shown}`)
    console.log(
      `  ${((performance.now() - started) / 1000).toFixed(1)} s. ${input} tokens in, ${cacheWrite} written to the cache, ${cacheRead} read from it, ${output} out. $${costOf(usage).toFixed(5)}`,
    )
  } catch (error) {
    if (!(error instanceof AiFailure)) throw error
    failed++
    console.log(`\n  No reply: ${error.message} ${JSON.stringify(error.details)}`)
  }
}
console.log(`\n${talks.length - failed} worked, ${failed} failed. $${total.toFixed(4)} in all.`)
process.exit(failed ? 1 : 0)
