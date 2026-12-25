// Has Claude check written answers to our cases through the API's own code, and prints each piece of feedback with
// what to look for, its time, its tokens and its cost: npm run try:feedback
// It needs ANTHROPIC_API_KEY in .env.local, and spends about 6 US cents of that account's API credits.
//
// Other answers, or only some of them:  npm run try:feedback -- my-answers.json a04 a11
// Only write the requests to a file:    npm run try:feedback -- --write requests.json
import { readFileSync, writeFileSync } from 'node:fs'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { CASES } from '../src/data/cases'
import { AiFailure } from '../api/src/ai/failure'
import { claudeKey } from '../api/src/ai/key'
import { claudeMarker, type Usage } from '../api/src/modules/feedback/claude'
import { replyShape } from '../api/src/modules/feedback/reply'
import { checkAnswer, DAILY_LIMIT, promptForCase } from '../api/src/modules/feedback/service'

/** `truth` is what a person says about the answer. It is only printed, never sent. */
type Answer = { id: string; caseId: string; text: string; truth: unknown }

const args = process.argv.slice(2)
const write = args.includes('--write') ? args.splice(args.indexOf('--write'), 2)[1] : undefined
const file = args[0]?.endsWith('.json') ? args.shift()! : 'scripts/feedback-answers.json'
const answers = (JSON.parse(readFileSync(file, 'utf8')) as Answer[]).filter(({ id }) => !args.length || args.includes(id))
const inputFor = ({ caseId, text }: Answer) => ({ caseId, answer: text, solutionOpened: false })

if (write) {
  const requests = await Promise.all(
    answers.map(async (answer) => {
      const { system, user } = await promptForCase(inputFor(answer))
      const { kind } = CASES.find((c) => c.id === answer.caseId)!
      // Claude gets the shape in a field of its own. Written out here, so that the file is all another model needs.
      const shape = JSON.stringify(zodOutputFormat(replyShape(kind)).schema)
      return { id: answer.id, system: `${system}\n\nTHE FORM OF YOUR REPLY\nReply with one JSON value that fits this JSON Schema, and nothing before or after it.\n${shape}`, user }
    }),
  )
  writeFileSync(write, JSON.stringify(requests, null, 2))
  console.log(`${requests.length} requests are in ${write}. Nothing was sent.`)
  process.exit()
}

// Claude Haiku 5.5, in US dollars per million tokens, for requests of up to 100,000 tokens.
const PRICE = { input: 0.1, cacheRead: 0.01, cacheWrite: 0.125, output: 0.5 }
const costOf = (used: Usage) =>
  (used.input * PRICE.input + used.cacheRead * PRICE.cacheRead + used.cacheWrite * PRICE.cacheWrite + used.output * PRICE.output) / 1e6

const key = claudeKey()
if (!key) throw new Error('Put ANTHROPIC_API_KEY in .env.local first. infra/README.md says how to make a key.')
const marker = claudeMarker(key)

const costs: number[] = []
let failed = 0
for (const answer of answers) {
  console.log(`\n--- ${answer.id}, ${answer.caseId}\n${answer.text}\n\nLook for: ${JSON.stringify(answer.truth, null, 2)}`)
  const started = performance.now()
  try {
    const { feedback, usage } = await checkAnswer(marker, inputFor(answer), AbortSignal.timeout(36_000))
    const { standing, parts, problems, works, next } = feedback
    console.log(`\n${standing}\n${parts.map(({ label, state }) => `${label}: ${state}`).join('. ')}.`)
    problems.forEach(({ part, quote, wrong, why, fix, sum }, i) =>
      console.log(`${i + 1}. [${part}] ${quote ? `"${quote}"` : '(not in the answer)'}\n   Wrong: ${wrong}\n   Why:   ${why}\n   Fix:   ${fix}${sum ? `\n          ${sum}` : ''}`),
    )
    for (const { quote, why } of works) console.log(`Works: "${quote}" ${why}`)
    console.log(`Next time: ${next}`)
    costs.push(costOf(usage))
    const { input, cacheRead, cacheWrite, output } = usage
    console.log(
      `  ${((performance.now() - started) / 1000).toFixed(1)} s. ${input} tokens in, ${cacheWrite} written to the cache, ${cacheRead} read from it, ${output} out. $${costOf(usage).toFixed(5)}`,
    )
  } catch (error) {
    if (!(error instanceof AiFailure)) throw error
    failed++
    console.log(`\n  No feedback: ${error.message} ${JSON.stringify(error.details)}`)
  }
}

if (costs.length) {
  const total = costs.reduce((sum, one) => sum + one, 0)
  // 20 students having all their answers checked on each of 30 days.
  const month = (each: number) => (each * DAILY_LIMIT * 20 * 30).toFixed(2)
  console.log(`\n${costs.length} checked, ${failed} failed. $${total.toFixed(4)} in all.`)
  console.log(`20 students using all ${DAILY_LIMIT} checks every day: $${month(total / costs.length)} a month at this average, $${month(Math.max(...costs))} if each cost as much as the dearest here.`)
}
process.exit(failed ? 1 : 0)
